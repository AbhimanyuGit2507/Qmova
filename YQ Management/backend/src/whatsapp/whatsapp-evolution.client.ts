import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { WhatsappLogger } from './whatsapp.logger';

export interface EvolutionError {
  message: string;
  status?: number;
  raw: string;
}

export interface FetchEvoResult {
  status: number;
  data: any;
  error?: EvolutionError;
}

export type InstanceState = 'connecting' | 'open' | 'close' | 'unconfigured';

/** Talks to the Evolution API (HTTP, error shaping, webhook registration) and holds the per-workspace helpers every WhatsApp service shares: tenant lookup and the diagnostic event log. */
@Injectable()
export class WhatsappEvolutionClient {
  private readonly logger = new Logger(WhatsappEvolutionClient.name);
  private readonly evoUrl =
    process.env.EVOLUTION_API_URL || 'http://localhost:8080';
  private readonly evoApiKey = process.env.EVOLUTION_API_KEY || '';
  private readonly appUrl = process.env.APP_URL || 'http://localhost:3001';
  // Public URL where the backend receives webhooks. In many deployments APP_URL
  // points to the frontend (Vercel). Provide BACKEND_PUBLIC_URL to explicitly
  // direct Evolution webhooks to the backend (Render) public URL, e.g.
  // BACKEND_PUBLIC_URL=https://api.qmova.yqbuddy.com
  private readonly backendPublicUrl =
    process.env.BACKEND_PUBLIC_URL || this.appUrl;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly whatsappLogger: WhatsappLogger,
  ) {}

  sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private buildEvolutionError(status: number, raw: string): EvolutionError {
    let message = 'Evolution API request failed';
    try {
      const parsed = JSON.parse(raw);
      const apiMessage =
        parsed?.response?.message || parsed?.message || parsed?.error;
      if (Array.isArray(apiMessage)) {
        message = apiMessage.join(', ');
      } else if (typeof apiMessage === 'string' && apiMessage.length > 0) {
        message = apiMessage;
      }
    } catch {
      if (raw.length > 0) message = raw;
    }

    this.logger.error(`Evolution API Error ${status}: ${message}`);
    return { message, status, raw };
  }

  private classifyNetworkError(path: string, error: unknown): EvolutionError {
    const message = error instanceof Error ? error.message : String(error);
    if (
      message.includes('aborted') ||
      message.includes('timeout') ||
      message.includes('ETIMEDOUT')
    ) {
      this.logger.error(`Evolution API timeout: ${path}`);
      return {
        message: `Evolution API request timed out for ${path}`,
        status: 408,
        raw: message,
      };
    }
    if (
      message.includes('ECONNREFUSED') ||
      message.includes('NetworkError') ||
      message.includes('fetch failed')
    ) {
      this.logger.error(`Evolution API unreachable: ${path}`);
      return {
        message:
          'Evolution API is unreachable. Check the service and network connectivity.',
        status: 503,
        raw: message,
      };
    }
    if (message.includes('ENOTFOUND') || message.includes('getaddrinfo')) {
      this.logger.error(`Evolution API DNS failure: ${path}`);
      return {
        message: 'Cannot resolve Evolution API host. Check EVOLUTION_API_URL.',
        status: 503,
        raw: message,
      };
    }
    this.logger.error(`Evolution API network error for ${path}: ${message}`);
    return {
      message: `Evolution API network error for ${path}: ${message}`,
      status: 502,
      raw: message,
    };
  }

  async logTenantEvent(tenantId: string, action: string, details?: any) {
    try {
      const logEntry = {
        timestamp: new Date().toISOString(),
        action,
        details: details || {},
      };

      const key = `whatsapp:logs:${tenantId}`;
      await this.redisService.client.lpush(key, JSON.stringify(logEntry));
      await this.redisService.client.ltrim(key, 0, 99); // Keep last 100 logs

      this.logger.debug(`[Tenant ${tenantId}] logged action: ${action}`);
    } catch (e) {
      this.logger.error(`Failed to push tenant event log for ${tenantId}`, e);
    }
  }

  async getTenantLogs(tenantId: string) {
    try {
      const key = `whatsapp:logs:${tenantId}`;
      const logs = await this.redisService.client.lrange(key, 0, -1);
      return logs.map((log) => JSON.parse(log));
    } catch (e) {
      this.logger.error(`Failed to fetch tenant event logs for ${tenantId}`, e);
      return [];
    }
  }

  // Dev helper: read a Redis debug key (returns parsed JSON when possible)
  async getDebugKey(key: string) {
    try {
      const raw = await this.redisService.client.get(key);
      if (!raw) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    } catch (e) {
      this.logger.warn(
        `Failed to read debug key ${key}: ${e instanceof Error ? e.message : e}`,
      );
      return null;
    }
  }

  async fetchEvo(
    path: string,
    method: string = 'GET',
    body?: any,
    timeoutMs: number = 15000,
    silent: boolean = false,
  ): Promise<FetchEvoResult> {
    const startTime = Date.now();
    const fullUrl = `${this.evoUrl}${path}`;

    if (!this.evoUrl) {
      const errorMsg = 'Evolution API URL is not configured.';
      this.logger.warn(
        {
          evoRequest: { method, url: fullUrl, path, body },
          error: errorMsg,
        },
        `Evolution API Skipped: ${method} ${path} -> ${errorMsg}`,
      );
      return {
        status: 0,
        data: null,
        error: { message: errorMsg, raw: '' },
      };
    }

    this.logger.log(
      {
        evoRequest: { method, url: fullUrl, path, body: body || null },
      },
      `Evolution API Request: ${method} ${path}`,
    );
    this.whatsappLogger.logRequest(fullUrl, method, body);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(fullUrl, {
        method,
        headers: {
          'Content-Type': 'application/json',
          apikey: this.evoApiKey,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const text = await res.text();
      const durationMs = Date.now() - startTime;
      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }

      if (!res.ok) {
        const evolutionError = this.buildEvolutionError(res.status, text);
        if (!silent) {
          this.logger.error(
            {
              evoRequest: { method, url: fullUrl, path, body },
              evoResponse: { status: res.status, raw: text, parsed },
              durationMs,
            },
            `Evolution API Failed [Status ${res.status}]: ${method} ${path} (${durationMs}ms) -> ${evolutionError.message}`,
          );
          this.whatsappLogger.logResponse(fullUrl, method, res.status, {
            raw: text,
            parsed,
            error: evolutionError,
          });
        }
        return { status: res.status, data: parsed, error: evolutionError };
      }

      this.logger.log(
        {
          evoRequest: { method, url: fullUrl, path, body },
          evoResponse: { status: res.status, parsed },
          durationMs,
        },
        `Evolution API Response [Status ${res.status}]: ${method} ${path} (${durationMs}ms) -> Success`,
      );
      this.whatsappLogger.logResponse(fullUrl, method, res.status, parsed);
      return { status: res.status, data: parsed };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const evolutionError = this.classifyNetworkError(path, error);
      if (!silent) {
        this.logger.error(
          {
            evoRequest: { method, url: fullUrl, path, body },
            evolutionError,
            durationMs,
          },
          `Evolution API Network/Timeout Error: ${method} ${path} (${durationMs}ms) -> ${evolutionError.message}`,
        );
        this.whatsappLogger.error(
          'Evolution-API-Network',
          `Network error for ${method} ${path}: ${evolutionError.message}`,
        );
      }
      return {
        status: evolutionError.status ?? 502,
        data: null,
        error: evolutionError,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  extractQr(data: any): string | null {
    if (!data) return null;
    // Base64 image string directly
    if (typeof data === 'string' && data.startsWith('data:image')) return data;
    // Raw QR code text (the actual string that would be encoded in the QR)
    // Evolution API often returns this in the `code` field
    if (
      typeof data?.code === 'string' &&
      data.code.length > 10 &&
      !data.code.startsWith('data:image')
    )
      return data.code;
    if (
      typeof data?.qrCode === 'string' &&
      data.qrCode.length > 10 &&
      !data.qrCode.startsWith('data:image')
    )
      return data.qrCode;
    if (
      typeof data?.qr_code === 'string' &&
      data.qr_code.length > 10 &&
      !data.qr_code.startsWith('data:image')
    )
      return data.qr_code;
    // Base64 image in nested qrcode object
    if (data?.qrcode?.base64) return data.qrcode.base64;
    if (data?.qrcode?.image) return data.qrcode.image;
    if (data?.qrcode?.dataUrl) return data.qrcode.dataUrl;
    if (data?.base64) return data.base64;
    if (data?.base64Image) return data.base64Image;
    if (data?.instance?.qrcode?.base64) return data.instance.qrcode.base64;
    if (data?.instance?.qrcode?.image) return data.instance.qrcode.image;
    if (data?.instance?.qrcode?.dataUrl) return data.instance.qrcode.dataUrl;
    if (data?.instance?.qrCode) return data.instance.qrCode;
    // Fallback: any string qrcode field
    if (typeof data?.qrcode === 'string') return data.qrcode;
    if (typeof data?.qr === 'string' && data.qr.length > 10) return data.qr;
    if (typeof data?.qrCodeBase64 === 'string' && data.qrCodeBase64.length > 10)
      return data.qrCodeBase64;
    // Raw long strings (can be a raw QR value like "2@abc123...")
    if (typeof data === 'string' && data.length > 10) return data;
    if (typeof data?.response?.qrcode?.base64 === 'string')
      return data.response.qrcode.base64;
    if (typeof data?.response?.qrcode?.image === 'string')
      return data.response.qrcode.image;
    if (typeof data?.response?.qr === 'string' && data.response.qr.length > 10)
      return data.response.qr;
    // Additional nested fallbacks seen in some Evolution responses
    if (typeof data?.payload?.qr === 'string' && data.payload.qr.length > 10)
      return data.payload.qr;
    if (typeof data?.payload?.qrcode?.base64 === 'string')
      return data.payload.qrcode.base64;
    if (
      typeof data?.data?.instance?.qrcode === 'string' &&
      data.data.instance.qrcode.length > 10
    )
      return data.data.instance.qrcode;
    return null;
  }

  extractPairingCode(data: any): string | null {
    if (!data) return null;
    if (data?.pairingCode) return data.pairingCode;
    if (data?.code) return data.code;
    if (data?.instance?.pairingCode) return data.instance.pairingCode;
    if (data?.instance?.code) return data.instance.code;
    return null;
  }

  findInstanceByName(instances: any[], targetName: string): any {
    if (!Array.isArray(instances) || !targetName) return null;
    return (
      instances.find(
        (inst: any) =>
          inst?.name === targetName ||
          inst?.instanceName === targetName ||
          inst?.instance?.instanceName === targetName ||
          inst?.instance?.name === targetName,
      ) || null
    );
  }

  extractState(data: any): InstanceState {
    const status =
      data?.instance?.state ||
      data?.instance?.status ||
      data?.instance?.connectionStatus ||
      data?.state ||
      data?.connectionStatus ||
      'close';
    if (status === 'open' || status === 'connected') return 'open';
    if (status === 'connecting') return 'connecting';
    return 'close';
  }

  async setWebhook(instanceName: string) {
    if (!instanceName) {
      this.logger.warn('setWebhook called with empty instanceName');
      return;
    }

    const secretParams = process.env.WEBHOOK_SECRET
      ? `?secret=${process.env.WEBHOOK_SECRET}`
      : '';
    // Prefer a dedicated backend public URL for webhooks. APP_URL may be the
    // frontend public address (Vercel) which will cause Evolution to POST to
    // a URL that doesn't exist. Use BACKEND_PUBLIC_URL in production to avoid
    // that misconfiguration.
    const webhookBase = this.backendPublicUrl;
    const webhookUrl = `${webhookBase}/whatsapp/webhook/${instanceName}${secretParams}`;
    // Warn if APP_URL looks like a frontend host and BACKEND_PUBLIC_URL wasn't set
    if (
      !process.env.BACKEND_PUBLIC_URL &&
      /vercel\.app|vercel\.com|now\.sh/.test(this.appUrl)
    ) {
      this.logger.warn(
        `APP_URL (${this.appUrl}) looks like a frontend host. Consider setting BACKEND_PUBLIC_URL to the backend public URL so Evolution webhooks target the backend: e.g. BACKEND_PUBLIC_URL=https://qmova-backend.onrender.com`,
      );
    }
    this.logger.debug(
      `Setting webhook for ${instanceName} -> ${webhookUrl.split('?')[0]}`,
    );

    const result = await this.fetchEvo(`/webhook/set/${instanceName}`, 'POST', {
      webhook: {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: true,
        events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE', 'MESSAGES_UPDATE'],
      },
    });

    if (result.error) {
      this.logger.warn(
        `Failed to set webhook for ${instanceName}: ${result.error.message}`,
      );
      throw new HttpException(result.error.message, HttpStatus.BAD_GATEWAY);
    }

    this.logger.log(
      `Webhook set for ${instanceName} -> ${webhookUrl.split('?')[0]}`,
    );
  }

  async resolveTenant(targetId?: string) {
    if (!targetId) return null;
    let tenant = await this.prisma.tenant.findUnique({
      where: { id: targetId },
    });
    if (!tenant) {
      const ws = this.prisma.tenant?.findUnique
        ? await this.prisma.tenant.findUnique({
            where: { id: targetId },
          })
        : null;
      if (ws) {
        tenant = await this.prisma.tenant.findUnique({
          where: { id: ws.id },
        });
      }
    }
    if (!tenant) {
      const user = this.prisma.user?.findUnique
        ? await this.prisma.user.findUnique({
            where: { id: targetId },
            include: { tenant: true },
          })
        : null;
      if (user?.tenant) {
        tenant = user.tenant;
      }
    }
    return tenant;
  }

  extractMessageText(message: any): string {
    if (!message) return '';
    if (message.conversation) return message.conversation;
    if (message.extendedTextMessage?.text)
      return message.extendedTextMessage.text;
    if (message.buttonsResponseMessage?.selectedButtonId)
      return message.buttonsResponseMessage.selectedButtonId;
    if (message.listResponseMessage?.title)
      return message.listResponseMessage.title;
    if (message.imageMessage) return message.imageMessage.caption || '[Image]';
    if (message.audioMessage) return '[Audio]';
    if (message.videoMessage) return message.videoMessage.caption || '[Video]';
    if (message.documentMessage)
      return message.documentMessage.fileName || '[Document]';
    if (message.stickerMessage) return '[Sticker]';
    return '';
  }
}
