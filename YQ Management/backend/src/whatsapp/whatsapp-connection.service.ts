import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { WhatsappEvolutionClient } from './whatsapp-evolution.client';
import type {
  FetchEvoResult,
  InstanceState,
} from './whatsapp-evolution.client';
import { pickWhatsAppProvider } from './whatsapp-provider';

/** Linking a workspace to WhatsApp: QR and pairing-code flows, validation codes, status, disconnect and the sync that repairs instances after a restart. */
@Injectable()
export class WhatsappConnectionService {
  private readonly logger = new Logger(WhatsappConnectionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly evo: WhatsappEvolutionClient,
  ) {}

  /**
   * Syncs the database state of 'whatsappConnected: true' with the Evolution API.
   * If a tenant is supposed to be connected but their instance is missing/down, it attempts to recreate it.
   * Also prunes stale instances stuck in connecting state for > 5 minutes.
   */
  async syncAllInstances() {
    try {
      // Use silent=true to prevent log flooding on background syncs when API is completely down
      const evoRes = await this.evo.fetchEvo(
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
        select: {
          id: true,
          whatsappInstanceId: true,
          whatsappConnected: true,
          whatsappProvider: true,
          metaCloudPhoneNumberId: true,
        },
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
          await this.evo.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
        }
      }

      // 2. Sync tenants that should be connected
      const connectedTenants = allTenants.filter(
        (t) => t.whatsappConnected && pickWhatsAppProvider(t) === 'EVOLUTION',
      );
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
          await this.evo.logTenantEvent(tenant.id, 'AUTO_RECOVERY_STARTED', {
            reason: 'Instance missing from Evolution API',
          });

          // Try to recreate the instance structure without triggering a QR
          // (Evolution will restore session from PostgreSQL automatically on creation)
          const createResult = await this.evo.fetchEvo(
            '/instance/create',
            'POST',
            {
              instanceName,
              qrcode: false, // Do NOT request QR — the session should restore from DB
              integration: 'WHATSAPP-BAILEYS',
              syncFullHistory: false,
              readMessages: false,
            },
          );

          if (
            !createResult.error ||
            createResult.status === 409 ||
            createResult.status === 400
          ) {
            // Instance was created or already existed — set webhook and let it reconnect on its own
            await this.evo.setWebhook(instanceName).catch(() => {});
            this.logger.log(
              `Auto-recovery: Created instance ${instanceName} (session will restore from DB). Webhook set.`,
            );
            await this.evo.logTenantEvent(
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
            await this.evo.logTenantEvent(tenant.id, 'AUTO_RECOVERY_FAILED', {
              error: createResult.error?.message,
            });
          }
        } else {
          // Instance exists in Evolution API — check its state
          const stateRes = await this.evo.fetchEvo(
            `/instance/connectionState/${instanceName}`,
            'GET',
          );
          const state = this.evo.extractState(stateRes.data);

          if (state === 'open') {
            if (!tenant.whatsappConnected) {
              this.logger.warn(
                `Zombie socket detected for ${instanceName}! DB says disconnected, but Evolution API says open. Attempting soft restart...`,
              );
              // Ping connect to see if Evolution API can force a socket refresh
              await this.evo
                .fetchEvo(`/instance/connect/${instanceName}`, 'GET')
                .catch(() => {});
            }
            // Connected — just ensure webhook is configured
            await this.evo.setWebhook(instanceName).catch(() => {});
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

  // Return a cached QR (if any) from recent connect attempts stored in Redis.
  // This is safe for tenant-level access and allows frontend to render a QR instantly
  // while a fresh connect request runs in the background.
  async getCachedQr(tenantId: string) {
    const tenant = await this.evo.resolveTenant(tenantId);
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
      const qr = this.evo.extractQr(parsed);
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

  async connect(tenantId: string, forceRefresh = false) {
    const tenant = await this.evo.resolveTenant(tenantId);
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
    await this.evo.logTenantEvent(tenant.id, 'CONNECT_REQUESTED', {
      instanceName,
      forceRefresh,
    });

    // Step 1: Check if instance exists in Evolution API
    let stateRes = await this.evo.fetchEvo(
      `/instance/connectionState/${instanceName}`,
      'GET',
    );

    // If user explicitly requested a refresh, we delete the existing instance
    // to guarantee Evolution API generates a completely fresh session and QR.
    if (forceRefresh && !stateRes.error) {
      this.logger.log(
        `Force refresh requested. Deleting existing instance ${instanceName} to obtain fresh QR.`,
      );
      await this.evo.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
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
      await this.evo.logTenantEvent(tenant.id, 'INSTANCE_CREATION_STARTED', {
        instanceName,
      });

      let createResult = await this.evo.fetchEvo('/instance/create', 'POST', {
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
          await this.evo.logTenantEvent(
            tenant.id,
            'INSTANCE_CREATION_CONFLICT',
            {
              error: createResult.error.message,
            },
          );
          createResult = await this.evo.fetchEvo(
            `/instance/connect/${instanceName}`,
            'GET',
          );
        } else {
          await this.evo.logTenantEvent(tenant.id, 'INSTANCE_CREATION_FAILED', {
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

      await this.evo.logTenantEvent(tenant.id, 'INSTANCE_CREATED', {
        instanceName,
      });
      // Attempt to ensure webhook is set after creation so Evolution sends events
      try {
        await this.evo.setWebhook(instanceName);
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
      connectRes = await this.evo.fetchEvo(
        `/instance/connect/${instanceName}`,
        'GET',
      );
      if (!connectRes.error) break;
      this.logger.warn(
        `Connect attempt ${attempt} failed for ${instanceName}: ${connectRes.error.message}`,
      );
      if (attempt < maxAttempts) await this.evo.sleep(500);
    }

    if (connectRes.error) {
      await this.evo.logTenantEvent(tenant.id, 'CONNECT_FAILED', {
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
      await this.evo.setWebhook(instanceName);
    } catch (e) {
      this.logger.warn(
        `setWebhook failed for ${instanceName}: ${e instanceof Error ? e.message : e}`,
      );
    }

    const qr = this.evo.extractQr(connectRes.data);
    const state = this.evo.extractState(connectRes.data);

    if (qr) await this.evo.logTenantEvent(tenant.id, 'QR_GENERATED');
    this.logger.log(
      `WhatsApp connect result for ${instanceName}: state=${state}, qr=${qr ? 'present' : 'missing'}`,
    );

    // Log the actual QR type so we can debug rendering issues
    if (qr) {
      const isBase64Image = qr.startsWith('data:image');
      this.logger.log(
        `QR type for ${instanceName}: ${isBase64Image ? 'base64 image' : 'raw text string (length: ' + qr.length + ')'}`,
      );
      await this.evo.logTenantEvent(tenant.id, 'QR_READY', {
        type: isBase64Image ? 'base64' : 'text',
        length: qr.length,
      });
    } else {
      this.logger.warn(
        `No QR found in connect response for ${instanceName}. Raw data: ${JSON.stringify(connectRes.data)}`,
      );
      await this.evo.logTenantEvent(tenant.id, 'QR_MISSING', {
        rawData: JSON.stringify(connectRes.data).substring(0, 200),
      });

      // AUTO-RECOVERY FIX: If the instance didn't return a QR code and is not 'open', it's likely stuck in a broken state
      // (e.g. "conflict"). We should delete it from Evolution API so it can be cleanly recreated next time.
      if (state !== 'open') {
        this.logger.warn(
          `Instance ${instanceName} is broken (no QR and state is ${state}). Deleting from Evolution API for auto-recovery.`,
        );
        await this.evo.logTenantEvent(
          tenant.id,
          'INSTANCE_BROKEN_AUTO_DELETED',
          {
            instanceName,
          },
        );
        await this.evo.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');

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

  async generatePairingCode(tenantId: string, phoneNumber: string) {
    if (!phoneNumber)
      throw new HttpException(
        'Phone number is required for pairing code',
        HttpStatus.BAD_REQUEST,
      );
    const normalizedPhone = phoneNumber.replace(/[\s+-]/g, '');
    const tenant = await this.evo.resolveTenant(tenantId);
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
    await this.evo.logTenantEvent(tenant.id, 'PAIRING_CODE_REQUESTED', {
      instanceName,
      phone: normalizedPhone,
    });

    let stateRes = await this.evo.fetchEvo(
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
      await this.evo.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
      stateRes = {
        error: { message: 'deleted', raw: '' },
        status: 404,
        data: null,
      };
    }

    const needsCreation =
      stateRes.error && (stateRes.status === 404 || stateRes.status === 400);

    if (needsCreation) {
      await this.evo.logTenantEvent(tenant.id, 'INSTANCE_CREATION_STARTED', {
        instanceName,
      });
      let createResult = await this.evo.fetchEvo('/instance/create', 'POST', {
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
          await this.evo.logTenantEvent(
            tenant.id,
            'INSTANCE_CREATION_CONFLICT',
            {
              error: createResult.error.message,
            },
          );
          createResult = await this.evo.fetchEvo(
            `/instance/connect/${instanceName}`,
            'GET',
          );
        } else {
          await this.evo.logTenantEvent(tenant.id, 'INSTANCE_CREATION_FAILED', {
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
      await this.evo.logTenantEvent(tenant.id, 'INSTANCE_CREATED', {
        instanceName,
      });
    }

    const connectRes = await this.evo.fetchEvo(
      `/instance/connect/${instanceName}?number=${normalizedPhone}`,
      'GET',
    );

    if (connectRes.error) {
      await this.evo.logTenantEvent(tenant.id, 'PAIRING_CODE_FAILED', {
        error: connectRes.error.message,
      });
      throw new HttpException(connectRes.error.message, HttpStatus.BAD_GATEWAY);
    }

    if (!needsCreation) {
      try {
        await this.evo.setWebhook(instanceName);
      } catch (e) {}
    }

    const pairingCode = this.evo.extractPairingCode(connectRes.data);
    const qr = this.evo.extractQr(connectRes.data);
    const state = this.evo.extractState(connectRes.data);

    if (pairingCode) {
      await this.evo.logTenantEvent(tenant.id, 'PAIRING_CODE_GENERATED', {
        pairingCode,
      });
    } else {
      this.logger.warn(
        `No Pairing Code found in connect response for ${instanceName}. Raw data: ${JSON.stringify(connectRes.data)}`,
      );
      await this.evo.logTenantEvent(tenant.id, 'PAIRING_CODE_MISSING', {
        rawData: JSON.stringify(connectRes.data).substring(0, 200),
      });

      // AUTO-RECOVERY FIX
      if (state !== 'open') {
        this.logger.warn(
          `Instance ${instanceName} is broken (no Pairing Code and state is ${state}). Deleting from Evolution API for auto-recovery.`,
        );
        await this.evo.logTenantEvent(
          tenant.id,
          'INSTANCE_BROKEN_AUTO_DELETED',
          {
            instanceName,
          },
        );
        await this.evo.fetchEvo(`/instance/delete/${instanceName}`, 'DELETE');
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

  /**
   * Records whether a linked phone is online. A workspace on the official API
   * is left alone: its old phone going offline does not affect its messages.
   */
  async setPhoneConnected(instanceName: string, connected: boolean) {
    await this.prisma.tenant.updateMany({
      where: {
        whatsappInstanceId: instanceName,
        OR: [
          { whatsappProvider: 'EVOLUTION' },
          { metaCloudPhoneNumberId: null },
        ],
      },
      data: {
        whatsappConnected: connected,
        ...(connected ? { whatsappProvider: 'EVOLUTION' as const } : {}),
      },
    });
  }

  /** Disconnects whichever connection the workspace is using. */
  async disconnect(tenantId: string) {
    const tenant = await this.evo.resolveTenant(tenantId);
    if (tenant && pickWhatsAppProvider(tenant) === 'META_CLOUD') {
      await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: {
          metaCloudAccountId: null,
          metaCloudPhoneNumberId: null,
          metaCloudToken: null,
          whatsappConnected: false,
        },
      });
      return { success: true };
    }
    if (!tenant || !tenant.whatsappInstanceId) {
      return { success: true };
    }

    const instanceName = tenant.whatsappInstanceId;

    // Attempt to logout from evolution API
    await this.evo.fetchEvo(`/instance/logout/${instanceName}`, 'DELETE');

    await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { whatsappConnected: false },
    });

    return { success: true };
  }

  async status(tenantId: string) {
    const tenant = await this.evo.resolveTenant(tenantId);
    if (tenant && pickWhatsAppProvider(tenant) === 'META_CLOUD') {
      return {
        state: 'open' as InstanceState,
        provider: 'META_CLOUD' as const,
        whatsappConnected: true,
        connectedNumber: tenant.whatsappPhone || undefined,
      };
    }
    if (!tenant || !tenant.whatsappInstanceId) {
      return { state: 'unconfigured' as InstanceState };
    }

    const instanceName = tenant.whatsappInstanceId;
    const stateResult = await this.evo.fetchEvo(
      `/instance/connectionState/${instanceName}`,
      'GET',
    );

    if (stateResult.error) {
      if (stateResult.status === 404) {
        this.logger.warn(
          `WhatsApp instance ${instanceName} not found in Evolution API. Keeping instance name for reconnection.`,
        );
        await this.setPhoneConnected(instanceName, false);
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

    const state = this.evo.extractState(stateResult.data);
    const isConnected = state === 'open';

    // DO NOT fetch /instance/connect here! Polling it breaks QR rotation in Baileys.
    // The QR code is handled via /whatsapp/connect and cached via webhooks in Redis.

    if (isConnected !== tenant.whatsappConnected)
      await this.setPhoneConnected(instanceName, isConnected);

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
    const resolvedTenant = await this.evo.resolveTenant(tenantId);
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

  private generateCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const timestamp = Date.now().toString(36).toUpperCase();
    const randomPart = Array.from({ length: 8 }, () =>
      chars.charAt(Math.floor(Math.random() * chars.length)),
    ).join('');
    return `WVC-${timestamp}-${randomPart}`;
  }

  async generateValidationCode(tenantId: string) {
    const tenant = await this.evo.resolveTenant(tenantId);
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
    const tenant = await this.evo.resolveTenant(tenantId);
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

    const fetchResult = await this.evo.fetchEvo(
      '/instance/fetchInstances',
      'GET',
    );
    const existingInstances: any[] = fetchResult.data ?? [];
    const existingInstance = this.evo.findInstanceByName(
      existingInstances,
      instanceName,
    );

    if (!fetchResult.error && existingInstance) {
      const existingState = this.evo.extractState(existingInstance);
      this.logger.log(
        `Instance ${instanceName} already exists in Evolution API with state=${existingState}. Reusing.`,
      );

      if (existingState === 'open' || existingState === 'connecting') {
        let qr = this.evo.extractQr(existingInstance);
        if (!qr && existingState === 'connecting') {
          const connectRes = await this.evo.fetchEvo(
            `/instance/connect/${instanceName}`,
            'GET',
          );
          if (!connectRes.error) {
            qr = this.evo.extractQr(connectRes.data);
          }
        }
        await this.evo.setWebhook(instanceName);
        return {
          instanceName,
          state: existingState,
          qr: qr || undefined,
        };
      }

      createResult = await this.evo.fetchEvo(
        `/instance/connect/${instanceName}`,
        'GET',
      );
    } else {
      createResult = await this.evo.fetchEvo('/instance/create', 'POST', {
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
        createResult = await this.evo.fetchEvo(
          `/instance/connect/${instanceName}`,
          'GET',
        );
      } else if (createResult.status === 401) {
        this.logger.error(
          `Evolution API auth failed during instance create. Check EVOLUTION_API_KEY.`,
        );
        throw new HttpException(
          'Phone linking is not available right now. Please contact support.',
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
      await this.evo.setWebhook(instanceName);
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

    const stateResult = await this.evo.fetchEvo(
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

    const state = this.evo.extractState(stateResult.data);
    let qr =
      this.evo.extractQr(createResult.data) ||
      this.evo.extractQr(stateResult.data);

    if (state === 'connecting' && !qr) {
      this.logger.warn(
        `Instance ${instanceName} is connecting but QR code is not yet available. Attempting to fetch via connect endpoint.`,
      );
      const connectRes = await this.evo.fetchEvo(
        `/instance/connect/${instanceName}`,
        'GET',
      );
      if (!connectRes.error) {
        qr = this.evo.extractQr(connectRes.data);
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
}
