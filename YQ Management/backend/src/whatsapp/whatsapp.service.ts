import {
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { Cron } from '@nestjs/schedule';
import { WhatsappLogger } from './whatsapp.logger';
import { QueueGateway } from '../queue/queue.gateway';
import { WhatsappAiService } from './whatsapp-ai.service';
import { WhatsappChatbot } from './whatsapp.chatbot';
import {
  CommunicationLogService,
  CommunicationStatus,
} from '../communication/logging/communication-log.service';

import { ServiceService } from '../service/service.service';
import { AppointmentService } from '../appointment/appointment.service';
import { VisitService } from '../visit/visit.service';
import { TenantPaymentsService } from '../tenant-payments/tenant-payments.service';

interface EvolutionError {
  message: string;
  status?: number;
  raw: string;
}

interface FetchEvoResult {
  status: number;
  data: any;
  error?: EvolutionError;
}

type InstanceState = 'connecting' | 'open' | 'close' | 'unconfigured';

@Injectable()
export class WhatsappService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappService.name);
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
    private prisma: PrismaService,
    private redisService: RedisService,
    private readonly whatsappLogger: WhatsappLogger,
    @Inject(forwardRef(() => QueueGateway))
    private readonly queueGateway: QueueGateway,
    @Inject(forwardRef(() => ServiceService))
    private readonly serviceService: ServiceService,
    @Inject(forwardRef(() => AppointmentService))
    private readonly appointmentService: AppointmentService,
    @Inject(forwardRef(() => VisitService))
    private readonly visitService: VisitService,
    @Inject(forwardRef(() => TenantPaymentsService))
    private readonly tenantPaymentsService: TenantPaymentsService,
    @Inject(forwardRef(() => CommunicationLogService))
    private readonly communicationLogService: CommunicationLogService,
    private readonly whatsappAiService: WhatsappAiService,
  ) {}

  async onModuleInit() {
    this.logger.log(
      'WhatsappService initialized. Starting sync of WhatsApp instances...',
    );
    // We wait briefly to ensure Prisma and Redis are fully connected
    setTimeout(() => this.syncAllInstances(), 5000);
  }

  private sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  @Cron('0 */5 * * * *')
  async handleCronSync() {
    this.logger.debug(
      'Running background auto-recovery sync for WhatsApp instances...',
    );
    await this.syncAllInstances();
  }

  /**
   * Syncs the database state of 'whatsappConnected: true' with the Evolution API.
   * If a tenant is supposed to be connected but their instance is missing/down, it attempts to recreate it.
   * Also prunes stale instances stuck in connecting state for > 5 minutes.
   */
  async syncAllInstances() {
    try {
      // Use silent=true to prevent log flooding on background syncs when API is completely down
      const evoRes = await this.fetchEvo(
        '/instance/fetchInstances',
        'GET',
        undefined,
        15000,
        true,
      );
      // If Evolution API is unreachable (cold start, restart), skip sync entirely
      if (evoRes.error) {
        this.logger.debug(
          `syncAllInstances: Evolution API unreachable (${evoRes.error.message}). Skipping sync to avoid false disconnects.`,
        );
        return;
      }

      const activeInstancesData = Array.isArray(evoRes?.data)
        ? evoRes.data
        : [];
      const activeInstances = activeInstancesData.map(
        (i: any) => i.instance?.instanceName || i.name || i.instanceName,
      );

      // Build a set of instance names owned by a tenant (never prune these)
      const allTenants = await this.prisma.tenant.findMany({
        where: { whatsappInstanceId: { not: null } },
        select: { id: true, whatsappInstanceId: true, whatsappConnected: true },
      });
      const ownedInstances = new Set(
        allTenants.map((t) => t.whatsappInstanceId).filter(Boolean),
      );

      // 1. Only prune ORPHANED 'connecting' instances (not owned by any tenant)
      //    Never prune tenant-owned instances — Evolution may be reconnecting from PostgreSQL.
      const twentyMinutesAgo = new Date(Date.now() - 20 * 60 * 1000);
      for (const instance of activeInstancesData) {
        const instanceName =
          instance.instance?.instanceName ||
          instance.name ||
          instance.instanceName;
        if (!instanceName) continue;

        // Skip any instance that belongs to a tenant
        if (ownedInstances.has(instanceName)) continue;

        const status =
          instance.connectionStatus ||
          instance.instance?.state ||
          instance.state;
        const updatedAtStr = instance.updatedAt || instance.createdAt;
        if (!updatedAtStr) continue;

        const updatedAt = new Date(updatedAtStr);
        if (status === 'connecting' && updatedAt < twentyMinutesAgo) {
          this.logger.warn(
            `Orphaned instance ${instanceName} stuck in connecting for >20 mins. Pruning...`,
          );
          await this.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
        }
      }

      // 2. Sync tenants that should be connected
      const connectedTenants = allTenants.filter((t) => t.whatsappConnected);
      for (const tenant of connectedTenants) {
        if (!tenant.whatsappInstanceId) continue;
        const instanceName = tenant.whatsappInstanceId;

        if (!activeInstances.includes(instanceName)) {
          // Instance not found in Evolution API.
          // With DATABASE_SAVE_DATA_INSTANCE=true, Evolution API persists sessions to PostgreSQL.
          // After a cold start / redeploy, Evolution loads them automatically — we must give it
          // time before treating this as a genuine disconnect.
          this.logger.warn(
            `Tenant ${tenant.id} instance ${instanceName} not found in Evolution API. Will attempt soft recovery (create-without-QR).`,
          );
          await this.logTenantEvent(tenant.id, 'AUTO_RECOVERY_STARTED', {
            reason: 'Instance missing from Evolution API',
          });

          // Try to recreate the instance structure without triggering a QR
          // (Evolution will restore session from PostgreSQL automatically on creation)
          const createResult = await this.fetchEvo('/instance/create', 'POST', {
            instanceName,
            qrcode: false, // Do NOT request QR — the session should restore from DB
            integration: 'WHATSAPP-BAILEYS',
            syncFullHistory: false,
            readMessages: false,
          });

          if (
            !createResult.error ||
            createResult.status === 409 ||
            createResult.status === 400
          ) {
            // Instance was created or already existed — set webhook and let it reconnect on its own
            await this.setWebhook(instanceName).catch(() => {});
            this.logger.log(
              `Auto-recovery: Created instance ${instanceName} (session will restore from DB). Webhook set.`,
            );
            await this.logTenantEvent(
              tenant.id,
              'AUTO_RECOVERY_INSTANCE_CREATED',
              {
                instanceName,
              },
            );
          } else {
            this.logger.error(
              `Auto-recovery failed for ${instanceName}: ${createResult.error?.message}`,
            );
            await this.logTenantEvent(tenant.id, 'AUTO_RECOVERY_FAILED', {
              error: createResult.error?.message,
            });
          }
        } else {
          // Instance exists in Evolution API — check its state
          const stateRes = await this.fetchEvo(
            `/instance/connectionState/${instanceName}`,
            'GET',
          );
          const state = this.extractState(stateRes.data);

          if (state === 'open') {
            if (!tenant.whatsappConnected) {
              this.logger.warn(
                `Zombie socket detected for ${instanceName}! DB says disconnected, but Evolution API says open. Attempting soft restart...`,
              );
              // Ping connect to see if Evolution API can force a socket refresh
              await this.fetchEvo(
                `/instance/connect/${instanceName}`,
                'GET',
              ).catch(() => {});
            }
            // Connected — just ensure webhook is configured
            await this.setWebhook(instanceName).catch(() => {});
            this.logger.log(
              `Instance ${instanceName} is open. Webhook refreshed.`,
            );
          } else if (state === 'connecting') {
            // Reconnecting (likely loading from PostgreSQL after restart) — do nothing, let it complete
            this.logger.debug(
              `Instance ${instanceName} is reconnecting. Waiting for auto-reconnect from PostgreSQL...`,
            );
          } else {
            // state === 'close' — instance is registered but not reconnecting
            // This can happen if the session expired, phone is offline, or Evolution is waiting for backoff.
            // Do NOT call /connect here! Calling /connect while Evolution is naturally backing off
            // can corrupt the session or force a new QR code.
            // Evolution API natively handles reconnection with its own exponential backoff.
            // We just wait for the webhook to notify us of 'connection.update'.
            this.logger.debug(
              `Instance ${instanceName} is in 'close' state. Trusting Evolution API native auto-reconnect. No action taken.`,
            );
          }
        }
      }
    } catch (e) {
      this.logger.error(
        'Failed to sync WhatsApp instances during auto-recovery',
        e,
      );
    }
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

  // Return a cached QR (if any) from recent connect attempts stored in Redis.
  // This is safe for tenant-level access and allows frontend to render a QR instantly
  // while a fresh connect request runs in the background.
  async getCachedQr(tenantId: string) {
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant) return null;
    try {
      const key = `whatsapp:debug:${tenant.id}:connectRaw`;
      const raw = await this.redisService.client.get(key);
      if (!raw) return null;
      let parsed: any = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = raw;
      }
      const qr = this.extractQr(parsed);
      // Get TTL in seconds to inform frontend when cached QR expires
      let ttl = -2;
      try {
        ttl = await this.redisService.client.ttl(key);
      } catch (e) {
        /* ignore */
      }
      const expiresAt = ttl > 0 ? Date.now() + ttl * 1000 : null;
      return { qr: qr || null, expiresAt };
    } catch (e) {
      this.logger.warn(
        `Failed to read cached connectRaw for tenant ${tenantId}: ${e instanceof Error ? e.message : e}`,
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

  private extractQr(data: any): string | null {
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

  private extractPairingCode(data: any): string | null {
    if (!data) return null;
    if (data?.pairingCode) return data.pairingCode;
    if (data?.code) return data.code;
    if (data?.instance?.pairingCode) return data.instance.pairingCode;
    if (data?.instance?.code) return data.instance.code;
    return null;
  }

  private findInstanceByName(instances: any[], targetName: string): any {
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

  private extractState(data: any): InstanceState {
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

    this.logger.log(`Webhook set for ${instanceName} -> ${webhookUrl}`);
  }

  private async resolveTenant(targetId?: string) {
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

  async connect(tenantId: string, forceRefresh = false) {
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant)
      throw new HttpException('Tenant not found', HttpStatus.NOT_FOUND);

    let instanceName = tenant.whatsappInstanceId;
    if (!instanceName) {
      instanceName = `tenant_${tenant.id.substring(0, 8)}`;
      await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { whatsappInstanceId: instanceName },
      });
    }

    this.logger.log(
      `WhatsApp connect requested for tenant ${tenant.id} -> instance ${instanceName}. forceRefresh=${forceRefresh}`,
    );
    await this.logTenantEvent(tenant.id, 'CONNECT_REQUESTED', {
      instanceName,
      forceRefresh,
    });

    // Step 1: Check if instance exists in Evolution API
    let stateRes = await this.fetchEvo(
      `/instance/connectionState/${instanceName}`,
      'GET',
    );

    // If user explicitly requested a refresh, we delete the existing instance
    // to guarantee Evolution API generates a completely fresh session and QR.
    if (forceRefresh && !stateRes.error) {
      this.logger.log(
        `Force refresh requested. Deleting existing instance ${instanceName} to obtain fresh QR.`,
      );
      await this.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
      stateRes = {
        error: { message: 'deleted', raw: '' },
        status: 404,
        data: null,
      };
    }

    const needsCreation =
      stateRes.error && (stateRes.status === 404 || stateRes.status === 400);

    if (needsCreation) {
      this.logger.log(
        `Instance ${instanceName} not found, creating new instance for tenant ${tenant.id}.`,
      );
      await this.logTenantEvent(tenant.id, 'INSTANCE_CREATION_STARTED', {
        instanceName,
      });

      let createResult = await this.fetchEvo('/instance/create', 'POST', {
        instanceName,
        qrcode: true,
        integration: 'WHATSAPP-BAILEYS',
        syncFullHistory: false,
        readMessages: false,
      });

      if (createResult.error) {
        if (
          createResult.status === 403 ||
          createResult.status === 409 ||
          createResult.status === 400
        ) {
          this.logger.warn(
            `Instance ${instanceName} already exists or is reserved, attempting connect instead.`,
          );
          await this.logTenantEvent(tenant.id, 'INSTANCE_CREATION_CONFLICT', {
            error: createResult.error.message,
          });
          createResult = await this.fetchEvo(
            `/instance/connect/${instanceName}`,
            'GET',
          );
        } else {
          await this.logTenantEvent(tenant.id, 'INSTANCE_CREATION_FAILED', {
            error: createResult.error.message,
          });
          throw new HttpException(
            createResult.error.message,
            createResult.status === 401
              ? HttpStatus.BAD_GATEWAY
              : HttpStatus.BAD_REQUEST,
          );
        }
      }

      await this.logTenantEvent(tenant.id, 'INSTANCE_CREATED', {
        instanceName,
      });
      // Attempt to ensure webhook is set after creation so Evolution sends events
      try {
        await this.setWebhook(instanceName);
      } catch (e) {
        this.logger.warn(
          `setWebhook after creation failed for ${instanceName}: ${e instanceof Error ? e.message : e}`,
        );
      }
    }
    // Step 2: Request fresh connect (this forces Evolution to generate a new QR if not open)
    let connectRes: FetchEvoResult = {
      status: 0,
      data: null,
      error: { message: 'no response', raw: '' },
    };
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      connectRes = await this.fetchEvo(
        `/instance/connect/${instanceName}`,
        'GET',
      );
      if (!connectRes.error) break;
      this.logger.warn(
        `Connect attempt ${attempt} failed for ${instanceName}: ${connectRes.error.message}`,
      );
      if (attempt < maxAttempts) await this.sleep(500);
    }

    if (connectRes.error) {
      await this.logTenantEvent(tenant.id, 'CONNECT_FAILED', {
        error: connectRes.error.message,
      });
      throw new HttpException(connectRes.error.message, HttpStatus.BAD_GATEWAY);
    }

    // Log the raw connect response for debugging
    this.logger.log(
      `[DEBUG] Raw connect response for ${instanceName}: ${JSON.stringify(connectRes.data)}`,
    );

    // Persist raw connect response to Redis for short-term debugging (1 hour)
    try {
      // Keep cached connectRaw short-lived to avoid stale QR rendering on frontend
      await this.redisService.client.set(
        `whatsapp:debug:${tenant.id}:connectRaw`,
        JSON.stringify(connectRes.data),
        'EX',
        300,
      );
    } catch (e) {
      this.logger.warn(
        `Failed to persist raw connect response for ${instanceName}: ${e instanceof Error ? e.message : e}`,
      );
    }

    // Ensure webhook is set just in case (always try, even if creation path attempted earlier)
    try {
      await this.setWebhook(instanceName);
    } catch (e) {
      this.logger.warn(
        `setWebhook failed for ${instanceName}: ${e instanceof Error ? e.message : e}`,
      );
    }

    const qr = this.extractQr(connectRes.data);
    const state = this.extractState(connectRes.data);

    if (qr) await this.logTenantEvent(tenant.id, 'QR_GENERATED');
    this.logger.log(
      `WhatsApp connect result for ${instanceName}: state=${state}, qr=${qr ? 'present' : 'missing'}`,
    );

    // Log the actual QR type so we can debug rendering issues
    if (qr) {
      const isBase64Image = qr.startsWith('data:image');
      this.logger.log(
        `QR type for ${instanceName}: ${isBase64Image ? 'base64 image' : 'raw text string (length: ' + qr.length + ')'}`,
      );
      await this.logTenantEvent(tenant.id, 'QR_READY', {
        type: isBase64Image ? 'base64' : 'text',
        length: qr.length,
      });
    } else {
      this.logger.warn(
        `No QR found in connect response for ${instanceName}. Raw data: ${JSON.stringify(connectRes.data)}`,
      );
      await this.logTenantEvent(tenant.id, 'QR_MISSING', {
        rawData: JSON.stringify(connectRes.data).substring(0, 200),
      });

      // AUTO-RECOVERY FIX: If the instance didn't return a QR code and is not 'open', it's likely stuck in a broken state
      // (e.g. "conflict"). We should delete it from Evolution API so it can be cleanly recreated next time.
      if (state !== 'open') {
        this.logger.warn(
          `Instance ${instanceName} is broken (no QR and state is ${state}). Deleting from Evolution API for auto-recovery.`,
        );
        await this.logTenantEvent(tenant.id, 'INSTANCE_BROKEN_AUTO_DELETED', {
          instanceName,
        });
        await this.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');

        try {
          await this.redisService.client.del(
            `whatsapp:debug:${tenant.id}:connectRaw`,
          );
        } catch (e) {}
      }
    }

    return {
      instanceName,
      state: state === 'open' ? 'open' : 'connecting',
      qr: qr || undefined,
      // Signal to frontend whether QR is a base64 image or a raw text string
      qrType: qr
        ? qr.startsWith('data:image')
          ? 'base64'
          : 'text'
        : undefined,
    };
  }

  async checkNumberExists(
    tenantId: string,
    phoneNumber: string,
  ): Promise<boolean> {
    if (!phoneNumber) return false;
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant || !tenant.whatsappInstanceId) return false;

    // Normalize phone number (strip +, -, spaces)
    const normalizedPhone = phoneNumber.replace(/[\s+-]/g, '');

    try {
      const res = await this.fetchEvo(
        `/chat/whatsappNumbers/${tenant.whatsappInstanceId}`,
        'POST',
        { numbers: [normalizedPhone] },
        5000, // 5 seconds timeout
      );

      if (res.error) {
        this.logger.warn(
          `Failed to check if number ${normalizedPhone} exists: ${res.error.message}`,
        );
        // If the Evolution API errors out, assume the number is NOT valid or WhatsApp is unreachable
        return false;
      }

      const data = Array.isArray(res.data) ? res.data : [res.data];
      const match = data.find((item: any) => item?.exists === true);

      return !!match;
    } catch (e) {
      this.logger.warn(
        `Exception checking number ${normalizedPhone}: ${e instanceof Error ? e.message : String(e)}`,
      );
      return false;
    }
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
    if (message.imageMessage)
      return message.imageMessage.caption || '[Image]';
    if (message.audioMessage) return '[Audio]';
    if (message.videoMessage)
      return message.videoMessage.caption || '[Video]';
    if (message.documentMessage)
      return message.documentMessage.fileName || '[Document]';
    if (message.stickerMessage) return '[Sticker]';
    return '';
  }

  async findChatMessages(
    instanceName: string,
    remoteJid: string,
    limit = 100,
  ): Promise<any[]> {
    if (!instanceName || !remoteJid) return [];
    try {
      const result = await this.fetchEvo(
        `/chat/findMessages/${instanceName}`,
        'POST',
        {
          where: {
            key: {
              remoteJid,
            },
          },
          limit,
        },
        12000,
      );

      if (result.error || !result.data) {
        return [];
      }

      const records =
        result.data?.messages?.records ||
        result.data?.records ||
        (Array.isArray(result.data) ? result.data : []);
      return records;
    } catch (e) {
      this.logger.warn(`Failed to fetch chat messages for ${remoteJid}: ${e}`);
      return [];
    }
  }

  async generatePairingCode(tenantId: string, phoneNumber: string) {
    if (!phoneNumber)
      throw new HttpException(
        'Phone number is required for pairing code',
        HttpStatus.BAD_REQUEST,
      );
    const normalizedPhone = phoneNumber.replace(/[\s+-]/g, '');
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant)
      throw new HttpException('Tenant not found', HttpStatus.NOT_FOUND);

    let instanceName = tenant.whatsappInstanceId;
    if (!instanceName) {
      instanceName = `tenant_${tenant.id.substring(0, 8)}`;
      await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { whatsappInstanceId: instanceName },
      });
    }

    this.logger.log(
      `WhatsApp pairing code requested for tenant ${tenant.id} -> instance ${instanceName}, phone ${normalizedPhone}`,
    );
    await this.logTenantEvent(tenant.id, 'PAIRING_CODE_REQUESTED', {
      instanceName,
      phone: normalizedPhone,
    });

    let stateRes = await this.fetchEvo(
      `/instance/connectionState/${instanceName}`,
      'GET',
    );

    // FORCE REFRESH for Pairing Code: If the instance exists but is not 'open',
    // it might be stuck in a QR code session. We MUST delete it and recreate
    // it to guarantee Evolution API generates a pairing code instead of returning the old QR.
    if (!stateRes.error && stateRes.data?.instance?.state !== 'open') {
      this.logger.log(
        `Deleting existing non-open instance ${instanceName} to force fresh pairing code generation.`,
      );
      await this.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
      stateRes = {
        error: { message: 'deleted', raw: '' },
        status: 404,
        data: null,
      };
    }

    const needsCreation =
      stateRes.error && (stateRes.status === 404 || stateRes.status === 400);

    if (needsCreation) {
      await this.logTenantEvent(tenant.id, 'INSTANCE_CREATION_STARTED', {
        instanceName,
      });
      let createResult = await this.fetchEvo('/instance/create', 'POST', {
        instanceName,
        qrcode: false,
        integration: 'WHATSAPP-BAILEYS',
        syncFullHistory: false,
        readMessages: false,
      });

      if (createResult.error) {
        if (
          createResult.status === 403 ||
          createResult.status === 409 ||
          createResult.status === 400
        ) {
          this.logger.warn(
            `Instance ${instanceName} already exists or is reserved, attempting connect instead.`,
          );
          await this.logTenantEvent(tenant.id, 'INSTANCE_CREATION_CONFLICT', {
            error: createResult.error.message,
          });
          createResult = await this.fetchEvo(
            `/instance/connect/${instanceName}`,
            'GET',
          );
        } else {
          await this.logTenantEvent(tenant.id, 'INSTANCE_CREATION_FAILED', {
            error: createResult.error.message,
          });
          throw new HttpException(
            createResult.error.message,
            createResult.status === 401
              ? HttpStatus.BAD_GATEWAY
              : HttpStatus.BAD_REQUEST,
          );
        }
      }
      await this.logTenantEvent(tenant.id, 'INSTANCE_CREATED', {
        instanceName,
      });
    }

    const connectRes = await this.fetchEvo(
      `/instance/connect/${instanceName}?number=${normalizedPhone}`,
      'GET',
    );

    if (connectRes.error) {
      await this.logTenantEvent(tenant.id, 'PAIRING_CODE_FAILED', {
        error: connectRes.error.message,
      });
      throw new HttpException(connectRes.error.message, HttpStatus.BAD_GATEWAY);
    }

    if (!needsCreation) {
      try {
        await this.setWebhook(instanceName);
      } catch (e) {}
    }

    const pairingCode = this.extractPairingCode(connectRes.data);
    const qr = this.extractQr(connectRes.data);
    const state = this.extractState(connectRes.data);

    if (pairingCode) {
      await this.logTenantEvent(tenant.id, 'PAIRING_CODE_GENERATED', {
        pairingCode,
      });
    } else {
      this.logger.warn(
        `No Pairing Code found in connect response for ${instanceName}. Raw data: ${JSON.stringify(connectRes.data)}`,
      );
      await this.logTenantEvent(tenant.id, 'PAIRING_CODE_MISSING', {
        rawData: JSON.stringify(connectRes.data).substring(0, 200),
      });

      // AUTO-RECOVERY FIX
      if (state !== 'open') {
        this.logger.warn(
          `Instance ${instanceName} is broken (no Pairing Code and state is ${state}). Deleting from Evolution API for auto-recovery.`,
        );
        await this.logTenantEvent(tenant.id, 'INSTANCE_BROKEN_AUTO_DELETED', {
          instanceName,
        });
        await this.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
      }

      throw new HttpException(
        'Failed to generate pairing code. The backend auto-recovered the instance. Please try again in a moment.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    this.logger.log(
      `WhatsApp pairing code result for ${instanceName}: state=${state}, pairingCode=${pairingCode ? 'present' : 'missing'}`,
    );

    return {
      instanceName,
      state: state === 'open' ? 'open' : 'connecting',
      pairingCode: pairingCode || undefined,
      qr: qr || undefined,
    };
  }

  async disconnect(tenantId: string) {
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant || !tenant.whatsappInstanceId) {
      return { success: true };
    }

    const instanceName = tenant.whatsappInstanceId;

    // Attempt to logout from evolution API
    await this.fetchEvo(`/instance/logout/${instanceName}`, 'DELETE');

    await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { whatsappConnected: false },
    });

    return { success: true };
  }

  async testMessage(tenantId: string, phone: string, message: string) {
    this.logger.log(
      `Initiating test message to ${phone} for tenant ${tenantId}`,
    );
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant || !tenant.whatsappInstanceId) {
      this.logger.warn(
        `Test message failed: WhatsApp not connected for tenant ${tenantId}`,
      );
      throw new HttpException(
        'WhatsApp is not connected',
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const result = await this.sendMessage(
        tenant.whatsappInstanceId,
        phone,
        message,
      );
      if (!result.success) {
        this.logger.error(`Test message to ${phone} failed: ${result.error}`);
        throw new HttpException(
          result.error || 'Failed to send message',
          HttpStatus.BAD_GATEWAY,
        );
      }
      this.logger.log(`Successfully sent test message to ${phone}`);
      return { success: true };
    } catch (error: any) {
      this.logger.error(
        `Exception during test message to ${phone}: ${error.message}`,
      );
      throw error instanceof HttpException
        ? error
        : new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async status(tenantId: string) {
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant || !tenant.whatsappInstanceId) {
      return { state: 'unconfigured' as InstanceState };
    }

    const instanceName = tenant.whatsappInstanceId;
    const stateResult = await this.fetchEvo(
      `/instance/connectionState/${instanceName}`,
      'GET',
    );

    if (stateResult.error) {
      if (stateResult.status === 404) {
        this.logger.warn(
          `WhatsApp instance ${instanceName} not found in Evolution API. Keeping instance name for reconnection.`,
        );
        await this.prisma.tenant.update({
          where: { id: tenant.id },
          data: { whatsappConnected: false },
        });
        return {
          instanceName,
          state: 'unconfigured' as InstanceState,
          whatsappConnected: false,
        };
      }
      this.logger.error(
        `Failed to get connection state for ${instanceName}: ${stateResult.error.message}`,
      );
      return {
        instanceName,
        state: 'close' as InstanceState,
        whatsappConnected: false,
        error: stateResult.error.message,
      };
    }

    const state = this.extractState(stateResult.data);
    const isConnected = state === 'open';

    // DO NOT fetch /instance/connect here! Polling it breaks QR rotation in Baileys.
    // The QR code is handled via /whatsapp/connect and cached via webhooks in Redis.

    if (isConnected && !tenant.whatsappConnected) {
      await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { whatsappConnected: true },
      });
    } else if (!isConnected && tenant.whatsappConnected) {
      await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { whatsappConnected: false },
      });
    }

    const finalState = isConnected
      ? ('open' as InstanceState)
      : state === 'connecting'
        ? ('connecting' as InstanceState)
        : ('close' as InstanceState);

    let connectedNumber: string | undefined;
    if (isConnected && stateResult.data?.ownerJid) {
      connectedNumber = stateResult.data.ownerJid.split('@')[0];
    } else if (isConnected && stateResult.data?.number) {
      connectedNumber = stateResult.data.number;
    }

    return {
      instanceName,
      state: finalState,
      whatsappConnected: isConnected,
      connectedNumber,
    };
  }

  async saveChatbotSettings(tenantId: string, settings: any) {
    const resolvedTenant = await this.resolveTenant(tenantId);
    if (!resolvedTenant)
      throw new HttpException('Tenant not found', HttpStatus.NOT_FOUND);
    const tenant = await this.prisma.tenant.update({
      where: { id: resolvedTenant.id },
      data: {
        chatbotEnabled: settings.enabled,
        chatbotConfig: settings.config,
      },
    });
    return {
      success: true,
      chatbotEnabled: tenant.chatbotEnabled,
      chatbotConfig: tenant.chatbotConfig,
    };
  }

  async handleWebhook(instanceName: string, payload: any) {
    this.logger.debug(
      `Webhook received for ${instanceName}: event=${payload?.event}`,
    );
    this.whatsappLogger.logWebhook(instanceName, payload?.event, payload);

    // Save last webhook payload for quick debugging (1 hour)
    try {
      await this.redisService.client.set(
        `whatsapp:debug:${instanceName}:lastWebhook`,
        JSON.stringify(payload),
        'EX',
        3600,
      );
    } catch (e) {
      this.logger.warn(
        `Failed to persist webhook payload for ${instanceName}: ${e instanceof Error ? e.message : e}`,
      );
    }

    try {
      if (payload?.event === 'connection.update' && payload?.data) {
        // Save rotated QR code to Redis if present
        if (payload.data.qr || payload.data.base64) {
          try {
            const tenant = await this.prisma.tenant.findFirst({
              where: { whatsappInstanceId: instanceName },
            });
            if (tenant) {
              const connectRaw = {
                base64: payload.data.base64,
                code: payload.data.qr,
              };
              await this.redisService.client.set(
                `whatsapp:debug:${tenant.id}:connectRaw`,
                JSON.stringify(connectRaw),
                'EX',
                300,
              );

              // Broadcast the QR update instantly to the frontend via WebSockets
              const qr = payload.data.base64 || payload.data.qr;
              const qrType = payload.data.base64 ? 'base64' : 'text';
              this.queueGateway.broadcastTenantUpdate(
                tenant.id,
                'whatsapp_connection_update',
                {
                  instanceName,
                  state: 'connecting',
                  qr,
                  qrType,
                },
              );
            }
          } catch (e) {}
        } else if (payload.data.state === 'connecting') {
          // It's connecting, but there's no QR code. This usually means the QR was scanned
          // and it's currently syncing. Broadcast qr: null to clear the UI QR code instantly.
          try {
            const tenant = await this.prisma.tenant.findFirst({
              where: { whatsappInstanceId: instanceName },
            });
            if (tenant) {
              this.queueGateway.broadcastTenantUpdate(
                tenant.id,
                'whatsapp_connection_update',
                {
                  instanceName,
                  state: 'connecting',
                  qr: null,
                },
              );
            }
          } catch (e) {}
        }

        const state = payload.data.state;
        const statusCode =
          payload.data.statusReason ||
          payload.data.statusCode ||
          payload.data.reason;

        if (state === 'close' || state === 'refused') {
          if (
            statusCode === 401 ||
            statusCode === 403 ||
            statusCode === '401' ||
            statusCode === '403'
          ) {
            await this.prisma.tenant.updateMany({
              where: { whatsappInstanceId: instanceName },
              data: { whatsappConnected: false },
            });
            this.logger.warn(
              `WhatsApp disconnected (Hard Logout - ${statusCode}) for instance ${instanceName}`,
            );

            const tenant = await this.prisma.tenant.findFirst({
              where: { whatsappInstanceId: instanceName },
            });
            if (tenant) {
              await this.logTenantEvent(tenant.id, 'DISCONNECTED', {
                reason: statusCode,
              });
              this.queueGateway.broadcastTenantUpdate(
                tenant.id,
                'whatsapp_connection_update',
                {
                  instanceName,
                  state: 'close',
                },
              );
            }

            // Delete the instance in Evolution to free up RAM since the user logged out permanently
            try {
              await this.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
              this.logger.log(
                `Instance ${instanceName} deleted from Evolution API due to hard logout.`,
              );
            } catch (e) {
              this.logger.warn(
                `Failed to delete instance ${instanceName} after hard logout: ${e}`,
              );
            }
          } else {
            this.logger.warn(
              `WhatsApp connection closed temporarily (Code ${statusCode}) for instance ${instanceName}. Waiting for auto-recovery...`,
            );
            const tenant = await this.prisma.tenant.findFirst({
              where: { whatsappInstanceId: instanceName },
            });
            if (tenant) {
              this.queueGateway.broadcastTenantUpdate(
                tenant.id,
                'whatsapp_connection_update',
                {
                  instanceName,
                  state: 'connecting',
                },
              );
            }
          }
        } else if (state === 'open') {
          await this.prisma.tenant.updateMany({
            where: { whatsappInstanceId: instanceName },
            data: { whatsappConnected: true },
          });
          this.logger.log(`WhatsApp connected for instance ${instanceName}`);
          const tenant = await this.prisma.tenant.findFirst({
            where: { whatsappInstanceId: instanceName },
          });
          if (tenant) {
            this.queueGateway.broadcastTenantUpdate(
              tenant.id,
              'whatsapp_connection_update',
              {
                instanceName,
                state: 'open',
              },
            );
          }
        }
        return { success: true };
      }

      // Dev helper: read a Redis debug key (returns parsed JSON when possible)
      // (moved to class method to avoid nesting function declarations)

      if (payload?.event === 'messages.update' && payload?.data) {
        const updates = Array.isArray(payload.data)
          ? payload.data
          : [payload.data];
        for (const update of updates) {
          const messageId = update?.key?.id || update?.keyId;
          const status = update?.update?.status || update?.status; // 2=SERVER_ACK, 3=DELIVERY_ACK, 4=READ, or strings
          if (messageId && status) {
            let statusStr = '';
            let commStatus: CommunicationStatus | null = null;
            if (status === 2 || status === 'SERVER_ACK') {
              statusStr = 'SENT (1 tick)';
              // Optional: upgrade to SENT if it wasn't already, but usually it's set on dispatch
            } else if (status === 3 || status === 'DELIVERY_ACK') {
              statusStr = 'DELIVERED (2 ticks)';
              commStatus = CommunicationStatus.DELIVERED;
            } else if (status === 4 || status === 'READ') {
              statusStr = 'READ (blue ticks)';
              commStatus = CommunicationStatus.READ;
            }

            if (statusStr) {
              const tenant = await this.prisma.tenant.findFirst({
                where: { whatsappInstanceId: instanceName },
              });
              if (tenant) {
                await this.logTenantEvent(tenant.id, 'MESSAGE_STATUS_UPDATE', {
                  messageId,
                  status: statusStr,
                });
                if (commStatus) {
                  await this.communicationLogService.updateStatusByProviderId(
                    messageId,
                    commStatus,
                  );

                  // Broadcast to frontend
                  this.queueGateway.broadcastTenantUpdate(
                    tenant.id,
                    'COMMUNICATION_STATUS_UPDATE',
                    {
                      messageId,
                      status: commStatus,
                    },
                  );
                }
              }
            }
          }
        }
        return { success: true };
      }

      if (payload?.event === 'messages.delete' && payload?.data) {
        const messageId =
          payload.data.keys?.[0]?.id || payload.data?.message?.key?.id;
        if (messageId) {
          const message = await this.prisma.message.findUnique({
            where: { whatsappId: messageId },
          });
          if (message) {
            await this.prisma.message.delete({ where: { id: message.id } });

            this.queueGateway.broadcastTenantUpdate(
              message.tenantId,
              'MESSAGE_DELETED',
              {
                messageId: message.id,
                phone: message.customerPhone,
              },
            );
          }
        }
        return { success: true };
      }

      if (payload?.event !== 'messages.upsert' || !payload?.data) {
        this.logger.debug(
          `Ignoring unsupported webhook event: ${payload?.event}`,
        );
        return { ignored: true };
      }

      const message = payload.data.message;
      const jid = payload.data.key?.remoteJid;
      const fromMe = !!payload.data.key?.fromMe;
      const messageId = payload.data.key?.id;
      const pushName = payload.data.pushName;

      if (!jid || jid.includes('@g.us') || jid.includes('@broadcast') || jid.includes('status@broadcast')) {
        this.logger.debug(`Ignoring non-direct or group message from ${jid}`);
        return { ignored: true };
      }

      if (messageId) {
        const isDuplicate = await this.redisService.client.get(
          `webhook_processed:${messageId}`,
        );
        if (isDuplicate) {
          this.logger.debug(
            `Ignoring duplicate webhook for messageId ${messageId}`,
          );
          return { ignored: true, reason: 'duplicate' };
        }
        await this.redisService.client.set(
          `webhook_processed:${messageId}`,
          '1',
          'EX',
          86400,
        ); // 24 hours
      }

      const phone = jid.split('@')[0];
      if (!phone) {
        this.logger.warn(`Could not extract phone from JID: ${jid}`);
        return { ignored: true };
      }

      const rawText = (this.extractMessageText(message) || '').trim();
      if (!rawText) {
        this.logger.debug(
          `Empty message or unsupported media type from ${phone}`,
        );
        return { ignored: true };
      }

      const tenant = await this.prisma.tenant.findFirst({
        where: { whatsappInstanceId: instanceName },
        include: {
          subscriptions: {
            include: { plan: true },
          },
        },
      });

      if (!tenant) {
        this.logger.warn(`No tenant found for instance ${instanceName}`);
        return { ignored: true };
      }

      // ── Handle Outgoing (fromMe: true) Messages Sent from WhatsApp Phone / Web / API ──
      if (fromMe) {
        this.logger.log(
          `[Outbound Webhook] Outgoing WhatsApp message to ${phone} on ${instanceName}: ${rawText.slice(0, 60)}`,
        );

        // 1. Check if message already exists by whatsappId
        if (messageId) {
          const existing = await this.prisma.message.findFirst({
            where: { tenantId: tenant.id, whatsappId: messageId },
          });
          if (existing) {
            this.logger.debug(
              `Outgoing message ${messageId} already exists in DB, skipping duplicate.`,
            );
            return { ignored: true, reason: 'already_persisted' };
          }
        }

        // 2. Prevent race duplicate with recently sent manager/system messages (within 15s)
        const recentThreshold = new Date(Date.now() - 15000);
        const recentSysMsg = await this.prisma.message.findFirst({
          where: {
            tenantId: tenant.id,
            customerPhone: phone,
            body: rawText,
            createdAt: { gte: recentThreshold },
          },
        });

        if (recentSysMsg) {
          if (!recentSysMsg.whatsappId && messageId) {
            await this.prisma.message.update({
              where: { id: recentSysMsg.id },
              data: { whatsappId: messageId },
            });
          }
          return { ignored: true, reason: 'recently_dispatched_by_system' };
        }

        // 3. Message was sent directly by human staff on WhatsApp phone / web: persist to DB
        const conversation = await this.prisma.customerConversation.upsert({
          where: {
            tenantId_customerPhone: {
              tenantId: tenant.id,
              customerPhone: phone,
            },
          },
          update: {
            lastMessageAt: new Date(),
            status: 'OPEN',
          },
          create: {
            tenantId: tenant.id,
            customerPhone: phone,
            status: 'OPEN',
            unreadCount: 0,
          },
        });

        const msgTimestamp = payload.data.messageTimestamp
          ? new Date(Number(payload.data.messageTimestamp) * 1000)
          : new Date();

        await this.prisma.message.create({
          data: {
            tenantId: tenant.id,
            customerPhone: phone,
            conversationId: conversation.id,
            body: rawText,
            sender: 'MANAGER',
            isRead: true,
            whatsappId: messageId || undefined,
            createdAt: msgTimestamp,
          },
        });

        this.queueGateway.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
          phone,
          conversationId: conversation.id,
        });

        // 4. Automatically pause bot session for this customer so human conversation isn't interrupted
        try {
          const session = await this.prisma.chatSession.findUnique({
            where: { tenantId_phone: { tenantId: tenant.id, phone } },
          });
          if (session) {
            const currentContext = (session.context as any) || {};
            await this.prisma.chatSession.update({
              where: { id: session.id },
              data: {
                lastActive: new Date(),
                context: {
                  ...currentContext,
                  isHumanPaused: true,
                  botMutedUntil: new Date(Date.now() + 7200 * 1000).toISOString(),
                },
              },
            });
          }
          // Enforce strict 2-hour bot muted lock in Redis
          await this.redisService.client.set(
            `bot_muted:${tenant.id}:${phone}`,
            '1',
            'EX',
            7200,
          );
        } catch (sessionErr) {
          this.logger.warn(
            `Failed to auto-pause bot on outgoing staff message: ${sessionErr}`,
          );
        }

        return { handled: true, action: 'outgoing_staff_message_logged' };
      }

      this.logger.log(
        `Received message from ${phone} on instance ${instanceName}: ${rawText}`,
      );

      const sub = tenant.subscriptions;
      let isActive = false;
      const now = new Date();

      if (sub) {
        if (sub.status === 'ACTIVE') {
          // Add a 3-day grace period for active subscriptions pending payment
          const graceEnd = new Date(sub.currentPeriodEnd);
          graceEnd.setDate(graceEnd.getDate() + 3);
          isActive = graceEnd > now;
        } else if (sub.status === 'TRIAL') {
          const endDate = sub.trialEndDate
            ? new Date(sub.trialEndDate)
            : new Date(sub.currentPeriodEnd);
          isActive = endDate > now;
        }
      }

      if (!isActive) {
        this.logger.warn(
          `Tenant ${tenant.id} subscription is ${sub?.status || 'missing'} or expired. Ignoring incoming WhatsApp message from ${phone}.`,
        );
        return { ignored: true, reason: 'subscription_inactive' };
      }

      // 0) CHECK IF USER IS RESPONDING TO A CSAT SURVEY
      try {
        const pendingReviewRequest = await this.prisma.reviewRequest.findFirst({
          where: {
            tenantId: tenant.id,
            customer: { phone },
            status: 'SENT',
          },
          orderBy: { sentAt: 'desc' },
        });

        const pendingSurveyVisit = pendingReviewRequest
          ? await this.prisma.visit.findUnique({
              where: { id: pendingReviewRequest.visitId },
            })
          : await this.prisma.visit.findFirst({
              where: {
                tenantId: tenant.id,
                customer: { phone },
                surveySent: true,
                rating: null,
                currentState: 'COMPLETED',
              },
              orderBy: { completedAt: 'desc' },
            });

        if (pendingSurveyVisit) {
          const rating = parseInt(rawText.trim(), 10);
          if (!isNaN(rating) && rating >= 1 && rating <= 5) {
            // Try to extract any text after the number as feedback
            const feedbackText = rawText.replace(/^\s*\d[.,\s-]*/, '').trim();

            await this.prisma.visit.update({
              where: { id: pendingSurveyVisit.id },
              data: {
                rating,
                ...(feedbackText ? { feedbackText } : {}),
              },
            });

            if (pendingReviewRequest) {
              await this.prisma.reviewRequest.update({
                where: { id: pendingReviewRequest.id },
                data: {
                  status: 'COMPLETED',
                  completedAt: new Date(),
                  rating,
                  feedback: feedbackText || null,
                  source: 'INTERNAL',
                },
              });
            }

            let replyMessage = 'Thank you for your feedback! We appreciate it.';

            if (rating <= 3) {
              await this.prisma.message.create({
                data: {
                  tenantId: tenant.id,
                  customerPhone: phone,
                  body: `🚨 Low Score Alert: Customer rated their experience ${rating}/5.`,
                  sender: 'SYSTEM',
                  isRead: false,
                },
              });
              replyMessage =
                "Thank you for your feedback. We are sorry your experience wasn't perfect. Our team has been notified and we will strive to do better next time.";
            } else {
              replyMessage = 'Thank you for your fantastic feedback!';
            }

            await this.sendMessage(instanceName, jid, replyMessage);
            return { handled: true, action: 'survey_collected' };
          }
        }
      } catch (e) {
        this.logger.error(`Error processing survey response: ${e}`);
      }

      // 1) ALWAYS LOG INCOMING MESSAGE TO INBOX, REGARDLESS OF CHATBOT SETTINGS
      const conversation = await this.prisma.customerConversation.upsert({
        where: {
          tenantId_customerPhone: {
            tenantId: tenant.id,
            customerPhone: phone,
          },
        },
        update: {
          lastMessageAt: new Date(),
          unreadCount: { increment: 1 },
          status: 'OPEN',
        },
        create: {
          tenantId: tenant.id,
          customerPhone: phone,
          status: 'OPEN',
          unreadCount: 1,
        },
      });

      if (messageId) {
        const existingMsg = await this.prisma.message.findFirst({
          where: { whatsappId: messageId, tenantId: tenant.id },
        });
        if (existingMsg) {
          this.logger.debug(
            `Message ${messageId} already exists in DB for tenant ${tenant.id}, skipping duplicate.`,
          );
          return { ignored: true, reason: 'duplicate_db' };
        }
      }

      await this.prisma.message.create({
        data: {
          tenantId: tenant.id,
          customerPhone: phone,
          conversationId: conversation.id,
          body: rawText,
          sender: 'CUSTOMER',
          isRead: false,
          whatsappId: messageId || undefined,
        },
      });

      this.queueGateway.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
        phone,
      });

      // 2) GATING FOR CHATBOT
      if (!tenant.chatbotEnabled) {
        this.logger.debug(`Chatbot disabled for tenant ${tenant.id}`);
        return { handled: true, action: 'logged_only' };
      }

      // 2a) Strict per-conversation rate limits in Redis: max 6 messages per 30 seconds
      const rateLimitKey = `ratelimit:chat:${tenant.id}:${phone}`;
      const currentRateCount = await this.redisService.client.incr(rateLimitKey);
      if (currentRateCount === 1) {
        await this.redisService.client.expire(rateLimitKey, 30);
      }
      if (currentRateCount > 6) {
        this.logger.warn(
          `Chat rate limit exceeded for ${phone} on tenant ${tenant.id} (${currentRateCount} msgs / 30s). Throttling bot reply.`,
        );
        return { handled: true, action: 'rate_limited' };
      }

      // 2b) Enforce 2-hour botMutedUntil human-handover lock
      const botMutedKey = `bot_muted:${tenant.id}:${phone}`;
      const isBotMuted = await this.redisService.client.get(botMutedKey);
      const upperMessageText = rawText.trim().toUpperCase();
      const isResetKeyword = ['MENU', 'BOT', 'START', 'RESET', '0'].includes(upperMessageText);

      if (isBotMuted && !isResetKeyword) {
        this.logger.debug(
          `Chatbot response suppressed for customer ${phone}: human handover active (muted until 2-hour lock expires).`,
        );
        return { handled: true, action: 'bot_muted_human_mode' };
      } else if (isBotMuted && isResetKeyword) {
        await this.redisService.client.del(botMutedKey);
        this.logger.log(`Customer ${phone} resumed bot with keyword: ${upperMessageText}`);
      }

      const subscription = tenant.subscriptions;
      const plan = subscription?.plan;
      let planFeatures = plan?.features as any;

      if (typeof planFeatures === 'string') {
        try {
          planFeatures = JSON.parse(planFeatures);
        } catch (e) {
          planFeatures = {};
        }
      }

      const isTrial = subscription?.status === 'TRIAL';
      const isSuperAdminTenant =
        tenant.subdomain === 'superadmin' ||
        tenant.id === 'c1a6ab78-2b28-4e89-8d4e-1234567890ab';
      const hasChatbot =
        isSuperAdminTenant ||
        isTrial ||
        planFeatures?.whatsappChatbot === true ||
        (tenant.branding as any)?.features?.whatsappChatbot === true;

      if (!hasChatbot) {
        this.logger.debug(
          `Chatbot blocked by subscription plan for tenant ${tenant.id}`,
        );
        return { handled: true, action: 'logged_only' };
      }

      // Delegate to chatbot (either AI or rule-based based on config)
      const useAiChatbot =
        tenant.chatbotConfig && (tenant.chatbotConfig as any).useAi;

      const createRuleBasedBot = () =>
        new WhatsappChatbot(
          this.prisma,
          async (jidToSend, textToSend) => {
            // Simulate realistic typing presence before dispatching bot reply
            await this.sendPresence(instanceName, phone, 'composing', 1500);
            await this.sendMessage(instanceName, jidToSend, textToSend);

            // Log outgoing bot message to Inbox
            await this.prisma.message.create({
              data: {
                tenantId: tenant.id,
                customerPhone: phone,
                conversationId: conversation.id,
                body: textToSend,
                sender: 'SYSTEM', // Treating Bot as SYSTEM to show badge in UI
                isRead: true,
              },
            });

            this.queueGateway.broadcastTenantUpdate(
              tenant.id,
              'NEW_INBOX_MESSAGE',
              {
                phone,
                conversationId: conversation.id,
              },
            );
          },
          async (jidToSend, listPayload) => {
            const res = await this.sendListMessage(
              instanceName,
              jidToSend,
              listPayload,
            );
            if (!res.success)
              throw new Error(res.error || 'Failed to send list message');
            // Log outgoing bot list message to Inbox as text summary
            await this.prisma.message.create({
              data: {
                tenantId: tenant.id,
                customerPhone: phone,
                conversationId: conversation.id,
                body: `[Interactive Menu]: ${listPayload.title || listPayload.description}`,
                sender: 'SYSTEM',
                isRead: true,
              },
            });

            this.queueGateway.broadcastTenantUpdate(
              tenant.id,
              'NEW_INBOX_MESSAGE',
              {
                phone,
                conversationId: conversation.id,
              },
            );
          },
          this.serviceService,
          this.appointmentService,
          this.visitService,
          this.tenantPaymentsService,
        );

      let processed;
      if (useAiChatbot) {
        try {
          processed = await this.whatsappAiService.processMessage(
            tenant,
            phone,
            jid,
            rawText,
            async (jidToSend, textToSend) => {
              // Simulate realistic typing presence before dispatching AI bot reply
              await this.sendPresence(instanceName, phone, 'composing', 1800);
              await this.sendMessage(instanceName, jidToSend, textToSend);

              // Log outgoing bot message to Inbox
              await this.prisma.message.create({
                data: {
                  tenantId: tenant.id,
                  customerPhone: phone,
                  conversationId: conversation.id,
                  body: textToSend,
                  sender: 'SYSTEM',
                  isRead: true,
                },
              });

              this.queueGateway.broadcastTenantUpdate(
                tenant.id,
                'NEW_INBOX_MESSAGE',
                {
                  phone,
                  conversationId: conversation.id,
                },
              );
            },
          );
        } catch (aiErr: any) {
          this.logger.warn(
            `AI chatbot failed (${aiErr?.message || aiErr}). Falling back to rule-based chatbot for customer ${phone}.`,
          );
          const fallbackBot = createRuleBasedBot();
          processed = await fallbackBot.process(tenant, phone, jid, rawText);
        }
      } else {
        const bot = createRuleBasedBot();
        processed = await bot.process(tenant, phone, jid, rawText);
      }

      if ((processed as any)?.isHandoverEvent) {
        // Enforce strict 2-hour human handover lock in Redis
        await this.redisService.client.set(botMutedKey, '1', 'EX', 7200);

        const cfg = (tenant.chatbotConfig as any) || {};
        const assignedName =
          cfg.agentName && cfg.agentName !== 'Support Team'
            ? cfg.agentName
            : 'Support Team';
        const assignedRole = cfg.fallbackAgentRole || null;

        // Log system handover marker into Message table
        await this.prisma.message.create({
          data: {
            tenantId: tenant.id,
            customerPhone: phone,
            conversationId: conversation.id,
            body: `🔔 Handover to Human Agent: Customer requested support. Assigned to ${assignedName}${assignedRole ? ` (${assignedRole})` : ''}.`,
            sender: 'SYSTEM',
            isRead: true,
          },
        });

        // Broadcast real-time agent handover alert to all tenant dashboard clients
        this.queueGateway.broadcastTenantUpdate(
          tenant.id,
          'HUMAN_HANDOVER_ALERT',
          {
            phone,
            conversationId: conversation.id,
            assignedAgentName: assignedName,
            assignedAgentId: cfg.fallbackAgentId || null,
            assignedAgentRole: assignedRole,
            requestedAt: new Date().toISOString(),
          },
        );

        this.queueGateway.broadcastTenantUpdate(
          tenant.id,
          'NEW_INBOX_MESSAGE',
          {
            phone,
            conversationId: conversation.id,
            isHumanPaused: true,
            assignedAgentName: assignedName,
            assignedAgentRole: assignedRole,
          },
        );
      }

      return { handled: true, action: 'chatbot' };
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      this.logger.error(
        `Error handling webhook for instance ${instanceName}`,
        e,
      );
      return { handled: false, error: errorMessage };
    }
  }

  async checkCanSendWhatsApp(
    instanceName: string,
  ): Promise<{ active: boolean; tenant: any }> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { whatsappInstanceId: instanceName },
      include: {
        subscriptions: true,
      },
    });

    if (!tenant) return { active: false, tenant: null };

    if (
      tenant.subdomain === 'superadmin' ||
      tenant.id === 'c1a6ab78-2b28-4e89-8d4e-1234567890ab'
    ) {
      return { active: true, tenant };
    }

    const sub = tenant.subscriptions;
    let isActive = false;
    const now = new Date();

    if (sub) {
      if (sub.status === 'ACTIVE') {
        const graceEnd = new Date(sub.currentPeriodEnd);
        graceEnd.setDate(graceEnd.getDate() + 3);
        isActive = graceEnd > now;
      } else if (sub.status === 'TRIAL') {
        const endDate = sub.trialEndDate
          ? new Date(sub.trialEndDate)
          : new Date(sub.currentPeriodEnd);
        isActive = endDate > now;
      }
    }

    if (!isActive) {
      this.logger.warn(
        `Tenant ${tenant.id} subscription is inactive/expired. Blocking outbound WhatsApp message.`,
      );
    }

    return { active: isActive, tenant };
  }

  async sendListMessage(
    instanceName: string,
    number: string,
    listPayload: {
      title: string;
      description: string;
      buttonText: string;
      footerText?: string;
      sections: {
        title: string;
        rows: { title: string; description?: string; rowId: string }[];
      }[];
    },
  ) {
    const normalizedNumber = number.replace(/\D/g, '');
    this.logger.debug(
      `Sending list message on ${instanceName} to: ${normalizedNumber}`,
    );

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }

    const result = await this.fetchEvo(
      `/message/sendList/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        ...listPayload,
      },
      25000,
    );

    if (result.error) {
      this.logger.error(
        `Failed to send List Message to ${normalizedNumber} on ${instanceName}: ${result.error.message}`,
      );
      return { success: false, error: result.error.message };
    }

    return { success: true, providerId: result.data?.key?.id };
  }

  async sendMetaCloudMessage(tenant: any, to: string, text: string) {
    if (!tenant.metaCloudToken || !tenant.metaCloudPhoneNumberId) {
      this.logger.warn(`Tenant ${tenant.id} missing Meta Cloud credentials`);
      return { success: false, error: 'Missing Meta Cloud credentials' };
    }

    const url = `https://graph.facebook.com/v19.0/${tenant.metaCloudPhoneNumberId}/messages`;
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: {
        preview_url: false,
        body: text,
      },
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tenant.metaCloudToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        this.logger.error(`Meta Cloud API error: ${JSON.stringify(data)}`);
        return {
          success: false,
          error: data.error?.message || 'Failed to send message',
        };
      }

      return { success: true, messageId: data.messages?.[0]?.id };
    } catch (e) {
      this.logger.error(`Error calling Meta Cloud API: ${e.message}`);
      return { success: false, error: e.message };
    }
  }

  async sendMetaCloudMediaMessage(
    tenant: any,
    to: string,
    mediaUrl: string,
    mediaType: string,
    caption: string,
  ) {
    if (!tenant.metaCloudToken || !tenant.metaCloudPhoneNumberId) {
      return { success: false, error: 'Missing Meta Cloud credentials' };
    }

    const url = `https://graph.facebook.com/v19.0/${tenant.metaCloudPhoneNumberId}/messages`;
    const typeMap: Record<string, string> = {
      image: 'image',
      video: 'video',
      audio: 'audio',
      document: 'document',
    };

    const type = typeMap[mediaType] || 'document';

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type,
      [type]: {
        link: mediaUrl,
        caption: caption || undefined,
      },
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tenant.metaCloudToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        this.logger.error(`Meta Cloud API error: ${JSON.stringify(data)}`);
        return {
          success: false,
          error: data.error?.message || 'Failed to send media',
        };
      }

      return { success: true, messageId: data.messages?.[0]?.id };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  async sendMetaCloudInteractiveMessage(
    tenant: any,
    to: string,
    interactivePayload: any,
  ) {
    if (!tenant.metaCloudToken || !tenant.metaCloudPhoneNumberId) {
      this.logger.warn(`Tenant ${tenant.id} missing Meta Cloud credentials`);
      return { success: false, error: 'Missing Meta Cloud credentials' };
    }

    const cleanTo = to.replace(/\D/g, '');
    const url = `https://graph.facebook.com/v21.0/${tenant.metaCloudPhoneNumberId}/messages`;

    let interactiveObj: any;

    if (interactivePayload.type === 'button') {
      const rawButtons = interactivePayload.action?.buttons || interactivePayload.buttons || [];
      const metaButtons = rawButtons.slice(0, 3).map((b: any, idx: number) => ({
        type: 'reply',
        reply: {
          id: String(b.id || b.reply?.id || idx + 1),
          title: String(b.title || b.reply?.title || b.displayText || `Option ${idx + 1}`).slice(0, 20),
        },
      }));

      interactiveObj = {
        type: 'button',
        body: { text: interactivePayload.body?.text || interactivePayload.text || 'Please choose an option:' },
        footer: interactivePayload.footer?.text || interactivePayload.footer ? { text: interactivePayload.footer?.text || interactivePayload.footer } : undefined,
        action: {
          buttons: metaButtons,
        },
      };
    } else if (interactivePayload.type === 'list' || interactivePayload.sections) {
      interactiveObj = {
        type: 'list',
        body: { text: interactivePayload.body?.text || interactivePayload.text || 'Please select from the options:' },
        footer: interactivePayload.footer?.text || interactivePayload.footer ? { text: interactivePayload.footer?.text || interactivePayload.footer } : undefined,
        action: {
          button: interactivePayload.action?.button || interactivePayload.buttonText || 'View Options',
          sections: interactivePayload.action?.sections || interactivePayload.sections || [],
        },
      };
    } else {
      return this.sendMetaCloudMessage(tenant, cleanTo, interactivePayload.text || interactivePayload.body?.text || '');
    }

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type: 'interactive',
      interactive: interactiveObj,
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tenant.metaCloudToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        this.logger.error(`Meta Cloud Interactive API error: ${JSON.stringify(data)}`);
        return { success: false, error: data.error?.message || 'Failed to send interactive message' };
      }

      return { success: true, messageId: data.messages?.[0]?.id };
    } catch (e: any) {
      this.logger.error(`Error sending Meta interactive message: ${e.message}`);
      return { success: false, error: e.message };
    }
  }

  async handleMetaIncomingWebhook(payload: any) {
    this.logger.debug('Processing Meta Cloud API incoming webhook payload');
    const entries = payload?.entry || [];

    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        if (change.field !== 'messages') continue;

        const value = change.value;
        const metadata = value?.metadata;
        const phoneNumberId = metadata?.phone_number_id;

        if (!phoneNumberId) continue;

        const tenant = await this.prisma.tenant.findFirst({
          where: { metaCloudPhoneNumberId: phoneNumberId },
          include: {
            subscriptions: {
              include: { plan: true },
            },
          },
        });

        if (!tenant) {
          this.logger.warn(`No tenant mapped to Meta phone_number_id: ${phoneNumberId}`);
          continue;
        }

        // Process Status Updates
        const statuses = value?.statuses || [];
        for (const status of statuses) {
          if (status.status === 'failed') {
            const errCode = status.errors?.[0]?.code;
            this.logger.error(`Meta message ${status.id} delivery failed: ${errCode} (${status.errors?.[0]?.message})`);
            if (errCode === 131042) {
              this.logger.error(`Tenant ${tenant.id} payment card failed on Meta Business Manager`);
            }
          }
        }

        // Process Messages
        const messages = value?.messages || [];
        for (const msg of messages) {
          const messageId = msg.id;
          const from = msg.from;
          if (!from) continue;

          const cleanPhone = from.replace(/\D/g, '');

          // Redis deduplication (24h)
          if (messageId) {
            const isDup = await this.redisService.client.get(`webhook_processed:meta:${messageId}`);
            if (isDup) {
              this.logger.debug(`Duplicate Meta webhook message ignored: ${messageId}`);
              continue;
            }
            await this.redisService.client.set(`webhook_processed:meta:${messageId}`, '1', 'EX', 86400);
          }

          let rawText = '';
          if (msg.type === 'text') {
            rawText = msg.text?.body || '';
          } else if (msg.type === 'interactive') {
            rawText =
              msg.interactive?.button_reply?.title ||
              msg.interactive?.button_reply?.id ||
              msg.interactive?.list_reply?.title ||
              msg.interactive?.list_reply?.id ||
              '';
          } else if (msg.type === 'button') {
            rawText = msg.button?.text || '';
          }

          rawText = rawText.trim();
          if (!rawText) continue;

          this.logger.log(`[Meta WhatsApp Inbound] Tenant ${tenant.name || tenant.id} from ${cleanPhone}: "${rawText}"`);

          // 1. Log to Conversation Inbox
          const conversation = await this.prisma.customerConversation.upsert({
            where: {
              tenantId_customerPhone: {
                tenantId: tenant.id,
                customerPhone: cleanPhone,
              },
            },
            update: {
              lastMessageAt: new Date(),
              unreadCount: { increment: 1 },
              status: 'OPEN',
            },
            create: {
              tenantId: tenant.id,
              customerPhone: cleanPhone,
              status: 'OPEN',
              unreadCount: 1,
            },
          });

          await this.prisma.message.create({
            data: {
              tenantId: tenant.id,
              customerPhone: cleanPhone,
              conversationId: conversation.id,
              body: rawText,
              sender: 'CUSTOMER',
              isRead: false,
              whatsappId: messageId || undefined,
            },
          });

          this.queueGateway.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
            phone: cleanPhone,
          });

          // 2. CSAT Review Response Check
          const pendingReview = await this.prisma.reviewRequest.findFirst({
            where: {
              tenantId: tenant.id,
              customer: { phone: cleanPhone },
              status: 'SENT',
            },
            orderBy: { sentAt: 'desc' },
          });

          if (pendingReview) {
            const rating = parseInt(rawText, 10);
            if (!isNaN(rating) && rating >= 1 && rating <= 5) {
              await this.prisma.reviewRequest.update({
                where: { id: pendingReview.id },
                data: { status: 'COMPLETED', completedAt: new Date(), rating },
              });
              await this.sendMetaCloudMessage(tenant, cleanPhone, 'Thank you for your rating! We appreciate your feedback.');
              continue;
            }
          }

          // 3. Bot Processing
          if (!tenant.chatbotEnabled) {
            continue;
          }

          // Check Rate Limit
          const rateKey = `ratelimit:chat:${tenant.id}:${cleanPhone}`;
          const currentCount = await this.redisService.client.incr(rateKey);
          if (currentCount === 1) await this.redisService.client.expire(rateKey, 30);
          if (currentCount > 6) {
            this.logger.warn(`Throttling bot for ${cleanPhone} on tenant ${tenant.id}`);
            continue;
          }

          const bot = new WhatsappChatbot(
            this.prisma,
            async (jid: string, textToSend: string) => {
              const targetPhone = jid.split('@')[0] || cleanPhone;
              await this.sendMetaCloudMessage(tenant, targetPhone, textToSend);

              await this.prisma.message.create({
                data: {
                  tenantId: tenant.id,
                  customerPhone: cleanPhone,
                  conversationId: conversation.id,
                  body: textToSend,
                  sender: 'SYSTEM',
                  isRead: true,
                },
              });

              this.queueGateway.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
                phone: cleanPhone,
                conversationId: conversation.id,
              });
            },
            async (jid: string, interactiveData: any) => {
              const targetPhone = jid.split('@')[0] || cleanPhone;
              await this.sendMetaCloudInteractiveMessage(tenant, targetPhone, interactiveData);

              await this.prisma.message.create({
                data: {
                  tenantId: tenant.id,
                  customerPhone: cleanPhone,
                  conversationId: conversation.id,
                  body: `[Interactive Menu]: ${interactiveData.title || interactiveData.text || 'Menu Options'}`,
                  sender: 'SYSTEM',
                  isRead: true,
                },
              });

              this.queueGateway.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
                phone: cleanPhone,
                conversationId: conversation.id,
              });
            },
            this.serviceService,
            this.appointmentService,
            this.visitService,
            this.tenantPaymentsService,
          );

          const botResult = await bot.process(tenant, cleanPhone, cleanPhone, rawText);

          if (!botResult.handled && (tenant.aiConfig as any)?.enabled) {
            await this.whatsappAiService.processMessage(
              tenant,
              cleanPhone,
              cleanPhone,
              rawText,
              async (recipientPhone: string, aiReplyText: string) => {
                await this.sendMetaCloudMessage(tenant, recipientPhone, aiReplyText);
                await this.prisma.message.create({
                  data: {
                    tenantId: tenant.id,
                    customerPhone: cleanPhone,
                    conversationId: conversation.id,
                    body: aiReplyText,
                    sender: 'SYSTEM',
                    isRead: true,
                  },
                });
              },
            );
          }
        }
      }
    }

    return { success: true };
  }

  /**
   * Simulate realistic WhatsApp typing presence ("typing...") via Evolution API.
   * Dispatches the presence indicator and waits for the delay before returning,
   * allowing bot responses to feel natural instead of immediate.
   */
  async sendPresence(
    instanceName: string,
    recipient: string,
    presence: 'composing' | 'available' | 'paused' = 'composing',
    delayMs: number = 1800,
  ) {
    if (!instanceName || !recipient) return;
    try {
      const normalizedNumber = recipient.replace(/\D/g, '');
      await this.fetchEvo(
        `/chat/sendPresence/${instanceName}`,
        'POST',
        {
          number: normalizedNumber,
          presence,
          delay: delayMs,
        },
        5000,
        true,
      );
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    } catch (e: any) {
      this.logger.debug(
        `sendPresence failed for ${recipient} on ${instanceName}: ${e?.message}`,
      );
    }
  }

  async sendMessage(instanceName: string, number: string, text: string) {
    if (!instanceName || !number || !text) {
      this.logger.warn(
        `sendMessage called with invalid params: instance=${instanceName}, number=${number}`,
      );
      return { success: false, error: 'Invalid parameters' };
    }

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }
    const tenant = check.tenant;

    const normalizedNumber = number.replace(/\D/g, '');
    this.logger.debug(
      `Sending message on ${instanceName} to normalized number: ${normalizedNumber}`,
    );

    const result = await this.fetchEvo(
      `/message/sendText/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        text,
        delay: 0,
        presence: 'composing',
      },
      25000,
    );

    if (result.error) {
      this.logger.error(
        `Failed to send WhatsApp message to ${normalizedNumber} on ${instanceName}: ${result.error.message}`,
      );
      if (tenant) {
        await this.logTenantEvent(tenant.id, 'MESSAGE_SEND_FAILED', {
          number: normalizedNumber,
          error: result.error.message,
        });

        // AUTO-REPAIR: If error indicates instance is disconnected or broken
        if (
          result.status === 401 ||
          result.status === 404 ||
          result.status === 428 ||
          result.status === 408 ||
          result.status === 502 ||
          result.status === 503 ||
          result.error.message.includes('not connected')
        ) {
          this.logger.warn(
            `Auto-repair triggered for ${instanceName}. Marking as disconnected due to send failure.`,
          );
          await this.prisma.tenant.update({
            where: { id: tenant.id },
            data: { whatsappConnected: false },
          });
          await this.logTenantEvent(tenant.id, 'DISCONNECTED', {
            reason:
              'Message dispatch failed. Instance likely silent-disconnected.',
          });
        }
      }
      let errorMsg = result.error.message;
      if (
        result.status === 408 ||
        result.status === 502 ||
        result.status === 503
      ) {
        errorMsg =
          'WhatsApp connection is temporarily unsynchronized. The system is auto-recovering the connection in the background. Please try again in 10-20 seconds.';
      }
      return { success: false, error: errorMsg };
    }

    this.logger.log(
      `Sent WhatsApp message to ${normalizedNumber} on ${instanceName}`,
    );
    if (tenant)
      await this.logTenantEvent(tenant.id, 'MESSAGE_SENT', {
        number: normalizedNumber,
        providerId: result.data?.key?.id,
      });
    return { success: true, providerId: result.data?.key?.id };
  }

  async updateMessageWhatsappId(messageId: string, whatsappId: string) {
    try {
      await this.prisma.message.update({
        where: { id: messageId },
        data: { whatsappId },
      });
    } catch (e) {
      this.logger.warn(
        `Could not update whatsappId for message ${messageId}`,
        e,
      );
    }
  }

  async deleteMessage(tenantId: string, messageId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant || !tenant.whatsappInstanceId) {
      throw new Error('WhatsApp not connected');
    }

    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });

    if (!message || message.tenantId !== tenantId) {
      throw new Error('Message not found');
    }

    if (!message.whatsappId) {
      // If it doesn't have a whatsappId yet, just delete from DB.
      await this.prisma.message.delete({ where: { id: messageId } });
      return { success: true };
    }

    // Call Evolution API to delete
    // Evolution API expects remoteJid and messageId (which is the whatsappId)
    // Actually, Evolution API /message/delete expects:
    // { "remoteJid": "number@s.whatsapp.net", "messageId": "..." }
    const url = `/message/delete/${tenant.whatsappInstanceId}`;
    const payload = {
      remoteJid: `${message.customerPhone}@s.whatsapp.net`,
      messageId: message.whatsappId,
    };

    try {
      const evoRes = await this.fetchEvo(url, 'POST', payload);

      if (evoRes.error) {
        throw new Error(evoRes.error.message);
      }
    } catch (e) {
      this.logger.warn(
        `Evolution API delete message failed: ${e instanceof Error ? e.message : String(e)}`,
      );
      // We will still delete from DB
    }

    await this.prisma.message.delete({ where: { id: messageId } });

    // Notify dashboard
    this.queueGateway.broadcastTenantUpdate(tenantId, 'MESSAGE_DELETED', {
      messageId,
      phone: message.customerPhone,
    });

    return { success: true };
  }

  // Send a message by resolving the tenant's configured instanceName.
  async sendToTenant(tenantId: string, number: string, text: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant || !tenant.whatsappConnected) {
      return { success: false, error: 'WhatsApp not connected' };
    }

    if (tenant.whatsappProvider === 'META_CLOUD') {
      const normalizedNumber = number.replace(/\D/g, '');
      return this.sendMetaCloudMessage(tenant, normalizedNumber, text);
    }

    if (!tenant || !tenant.whatsappInstanceId || !tenant.whatsappConnected) {
      this.logger.warn(
        `Tenant ${tenantId} WhatsApp is not configured or disconnected`,
      );
      return {
        success: false,
        error: 'WhatsApp not configured or disconnected',
      };
    }
    return this.sendMessage(tenant.whatsappInstanceId, number, text);
  }

  async sendMediaMessage(
    instanceName: string,
    number: string,
    base64: string,
    mediaType: string = 'image',
    caption: string = '',
    fileName?: string,
  ) {
    if (!instanceName || !number || !base64) {
      return { success: false, error: 'Invalid parameters' };
    }
    const normalizedNumber = number.replace(/\D/g, '');

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }

    // Determine mediatype, mimetype, and filename
    let mediatype = 'document';
    let mimetype = mediaType || 'application/octet-stream';
    let defaultFileName = 'file.bin';

    if (mediaType.startsWith('image/') || mediaType === 'image') {
      mediatype = 'image';
      mimetype = mediaType === 'image' ? 'image/png' : mediaType;
      defaultFileName = 'image.png';
    } else if (mediaType.includes('pdf') || mediaType === 'document') {
      mediatype = 'document';
      mimetype = 'application/pdf';
      defaultFileName = 'document.pdf';
    } else if (mediaType.startsWith('video/')) {
      mediatype = 'video';
      mimetype = mediaType;
      defaultFileName = 'video.mp4';
    } else if (mediaType.startsWith('audio/')) {
      mediatype = 'audio';
      mimetype = mediaType;
      defaultFileName = 'audio.mp3';
    }

    const finalFileName = fileName || defaultFileName;
    const cleanBase64 = base64.includes(';base64,')
      ? base64.split(';base64,')[1]
      : base64;

    const result = await this.fetchEvo(
      `/message/sendMedia/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        mediatype,
        media: cleanBase64,
        caption: caption || '',
        mimetype,
        fileName: finalFileName,
      },
    );
    if (result.error) {
      let errorMsg = result.error.message;
      if (
        result.status === 408 ||
        result.status === 502 ||
        result.status === 503
      ) {
        // Demote connection state so auto-healer can pick it up
        await this.prisma.tenant.updateMany({
          where: { whatsappInstanceId: instanceName },
          data: { whatsappConnected: false },
        });
        errorMsg =
          'WhatsApp connection is temporarily unsynchronized. The system is auto-recovering the connection in the background. Please try again in 10-20 seconds.';
      }
      return { success: false, error: errorMsg };
    }
    return { success: true, providerId: result.data?.key?.id };
  }

  async sendMediaToTenant(
    tenantId: string,
    number: string,
    base64: string,
    mediaType: string = 'image',
    caption: string = '',
    fileName?: string,
  ) {
    if (!tenantId) return { success: false, error: 'Missing tenantId' };
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant || !tenant.whatsappConnected) {
      return {
        success: false,
        error: 'Tenant WhatsApp not configured or connected',
      };
    }

    if (tenant.whatsappProvider === 'META_CLOUD') {
      const normalizedNumber = number.replace(/\D/g, '');
      return this.sendMetaCloudMediaMessage(
        tenant,
        normalizedNumber,
        base64,
        mediaType,
        caption,
      );
    }

    if (!tenant.whatsappInstanceId) {
      return {
        success: false,
        error: 'Tenant WhatsApp instance not configured',
      };
    }

    return this.sendMediaMessage(
      tenant.whatsappInstanceId,
      number,
      base64,
      mediaType,
      caption,
      fileName,
    );
  }

  async sendButtons(
    instanceName: string,
    number: string,
    text: string,
    footer: string,
    buttons: any[],
  ) {
    if (
      !instanceName ||
      !number ||
      !text ||
      !footer ||
      !Array.isArray(buttons) ||
      buttons.length === 0
    ) {
      this.logger.warn(
        `sendButtons called with invalid params: instance=${instanceName}, number=${number}`,
      );
      return { success: false, error: 'Invalid parameters' };
    }

    const normalizedNumber = number.replace(/\D/g, '');

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }

    const result = await this.fetchEvo(
      `/message/sendButtons/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        delay: 0,
        presence: 'composing',
        buttonMessage: { text, footer, buttons },
      },
    );

    if (result.error) {
      this.logger.error(
        `Failed to send WhatsApp buttons to ${normalizedNumber} on ${instanceName}: ${result.error.message}`,
      );
      let errorMsg = result.error.message;
      if (
        result.status === 408 ||
        result.status === 502 ||
        result.status === 503
      ) {
        // Demote connection state so auto-healer can pick it up
        await this.prisma.tenant.updateMany({
          where: { whatsappInstanceId: instanceName },
          data: { whatsappConnected: false },
        });
        errorMsg =
          'WhatsApp connection is temporarily unsynchronized. The system is auto-recovering the connection in the background. Please try again in 10-20 seconds.';
      }
      return { success: false, error: errorMsg };
    }

    this.logger.log(
      `Sent WhatsApp buttons to ${normalizedNumber} on ${instanceName}`,
    );
    return { success: true, providerId: result.data?.key?.id };
  }

  async requestFeedback(tenantId: string, phone: string, language: string) {
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant || !tenant.chatbotEnabled || !tenant.whatsappInstanceId) {
      this.logger.debug(
        `Skipping feedback request for tenant ${tenantId}: not configured`,
      );
      return;
    }

    const lang = language || 'en';
    const i18n = {
      en: 'Thanks for visiting! Please reply with a number from 1 to 5 to rate your experience (5 being excellent).',
      es: '¡Gracias por visitarnos! Por favor responde con un número del 1 al 5 para calificar tu experiencia (5 siendo excelente).',
      fr: 'Merci de votre visite ! Veuillez répondre par un chiffre de 1 à 5 pour évaluer votre expérience (5 étant excellent).',
    };
    const t = i18n[lang as keyof typeof i18n] || i18n.en;

    const result = await this.sendMessage(tenant.whatsappInstanceId, phone, t);
    if (!result.success) {
      this.logger.error(
        `Failed to send feedback request to ${phone} on ${tenant.whatsappInstanceId}: ${result.error}`,
      );
    }
  }

  private generateCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const timestamp = Date.now().toString(36).toUpperCase();
    const randomPart = Array.from({ length: 8 }, () =>
      chars.charAt(Math.floor(Math.random() * chars.length)),
    ).join('');
    return `WVC-${timestamp}-${randomPart}`;
  }

  async generateValidationCode(tenantId: string) {
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant) {
      throw new HttpException('Tenant not found', HttpStatus.NOT_FOUND);
    }

    const code = this.generateCode();
    await this.redisService.client.set(
      `whatsapp:validation-code:${tenantId}`,
      code,
      'EX',
      60,
    );

    this.logger.log(
      `Validation code generated for tenant ${tenantId}: ${code}`,
    );

    return { validationCode: code, expiresIn: 60 };
  }

  async connectWithValidationCode(tenantId: string, validationCode: string) {
    const tenant = await this.resolveTenant(tenantId);
    if (!tenant) {
      throw new HttpException('Tenant not found', HttpStatus.NOT_FOUND);
    }

    const storedCode = await this.redisService.client.get(
      `whatsapp:validation-code:${tenantId}`,
    );
    if (!storedCode || storedCode !== validationCode) {
      throw new HttpException(
        'Invalid or expired validation code',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.redisService.client.del(`whatsapp:validation-code:${tenantId}`);

    const instanceName =
      tenant.whatsappInstanceId || `tenant_${tenant.id.substring(0, 8)}`;
    this.logger.log(
      `WhatsApp connect with validation code for tenant ${tenant.id} -> instance ${instanceName}`,
    );

    if (!tenant.whatsappInstanceId) {
      await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { whatsappInstanceId: instanceName },
      });
    }

    let createResult: FetchEvoResult;

    const fetchResult = await this.fetchEvo('/instance/fetchInstances', 'GET');
    const existingInstances: any[] = fetchResult.data ?? [];
    const existingInstance = this.findInstanceByName(
      existingInstances,
      instanceName,
    );

    if (!fetchResult.error && existingInstance) {
      const existingState = this.extractState(existingInstance);
      this.logger.log(
        `Instance ${instanceName} already exists in Evolution API with state=${existingState}. Reusing.`,
      );

      if (existingState === 'open' || existingState === 'connecting') {
        let qr = this.extractQr(existingInstance);
        if (!qr && existingState === 'connecting') {
          const connectRes = await this.fetchEvo(
            `/instance/connect/${instanceName}`,
            'GET',
          );
          if (!connectRes.error) {
            qr = this.extractQr(connectRes.data);
          }
        }
        await this.setWebhook(instanceName);
        return {
          instanceName,
          state: existingState,
          qr: qr || undefined,
        };
      }

      createResult = await this.fetchEvo(
        `/instance/connect/${instanceName}`,
        'GET',
      );
    } else {
      createResult = await this.fetchEvo('/instance/create', 'POST', {
        instanceName,
        qrcode: true,
        integration: 'WHATSAPP-BAILEYS',
        syncFullHistory: false,
        readMessages: false,
      });
    }

    if (createResult.error) {
      if (
        createResult.status === 409 ||
        createResult.status === 400 ||
        createResult.status === 403
      ) {
        this.logger.warn(
          `Instance ${instanceName} already exists or conflict, attempting connect...`,
        );
        createResult = await this.fetchEvo(
          `/instance/connect/${instanceName}`,
          'GET',
        );
      } else if (createResult.status === 401) {
        this.logger.error(
          `Evolution API auth failed during instance create. Check EVOLUTION_API_KEY.`,
        );
        throw new HttpException(
          'Evolution API authentication failed. Check API key configuration.',
          HttpStatus.BAD_GATEWAY,
        );
      }
    }

    if (createResult.error) {
      const status =
        createResult.status >= 500
          ? HttpStatus.BAD_GATEWAY
          : HttpStatus.BAD_REQUEST;
      throw new HttpException(createResult.error.message, status);
    }

    try {
      await this.setWebhook(instanceName);
    } catch (webhookError) {
      if (
        webhookError instanceof HttpException &&
        webhookError.getStatus() === HttpStatus.BAD_GATEWAY
      ) {
        this.logger.warn(
          `Webhook setup failed for ${instanceName}, but continuing...`,
        );
      }
    }

    const stateResult = await this.fetchEvo(
      `/instance/connectionState/${instanceName}`,
      'GET',
    );
    if (stateResult.error) {
      this.logger.error(
        `Failed to fetch connection state for ${instanceName}: ${stateResult.error.message}`,
      );
      throw new HttpException(
        `Failed to check WhatsApp instance state: ${stateResult.error.message}`,
        HttpStatus.BAD_GATEWAY,
      );
    }

    const state = this.extractState(stateResult.data);
    let qr =
      this.extractQr(createResult.data) || this.extractQr(stateResult.data);

    if (state === 'connecting' && !qr) {
      this.logger.warn(
        `Instance ${instanceName} is connecting but QR code is not yet available. Attempting to fetch via connect endpoint.`,
      );
      const connectRes = await this.fetchEvo(
        `/instance/connect/${instanceName}`,
        'GET',
      );
      if (!connectRes.error) {
        qr = this.extractQr(connectRes.data);
      }
    }

    if (
      state === 'close' &&
      createResult.status !== 409 &&
      createResult.status !== 400
    ) {
      this.logger.warn(
        `Instance ${instanceName} returned state=close immediately after connect request.`,
      );
    }

    this.logger.log(
      `WhatsApp connect with validation code result for ${instanceName}: state=${state}, qr=${qr ? 'present' : 'missing'}`,
    );

    return {
      instanceName,
      state,
      qr: qr || undefined,
    };
  }

  async sendList(
    instanceName: string,
    number: string,
    title: string,
    description: string,
    buttonText: string,
    sections: any[],
  ) {
    if (!instanceName || !number || !sections) {
      this.logger.warn(`sendList called with invalid params`);
      return { success: false, error: 'Invalid parameters' };
    }

    const normalizedNumber = number.replace(/\D/g, '');

    const check = await this.checkCanSendWhatsApp(instanceName);
    if (!check.active) {
      return { success: false, error: 'Subscription inactive' };
    }
    const result = await this.fetchEvo(
      `/message/sendList/${instanceName}`,
      'POST',
      {
        number: normalizedNumber,
        title,
        description,
        buttonText,
        footerText: 'Powered by YQ',
        sections,
      },
    );

    if (result.error) {
      this.logger.error(
        `Failed to send WhatsApp List to ${normalizedNumber}: ${result.error.message}`,
      );
      let errorMsg = result.error.message;
      if (
        result.status === 408 ||
        result.status === 502 ||
        result.status === 503
      ) {
        errorMsg =
          'WhatsApp phone appears to be offline or unreachable. Please ensure it has an active internet connection.';
      }
      return { success: false, error: errorMsg };
    }

    return { success: true, providerId: result.data?.key?.id };
  }
}
