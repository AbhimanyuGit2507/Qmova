import {
  Injectable,
  Logger,
  OnModuleInit,
  Inject,
  forwardRef,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { WhatsappLogger } from './whatsapp.logger';
import { WhatsappEvolutionClient } from './whatsapp-evolution.client';
import {
  WhatsAppGatewayService,
  type WhatsAppSendOptions,
  type WhatsAppSendResult,
} from './whatsapp-gateway.service';
import type { ListMessage } from './whatsapp-meta.service';
import { MessagingConsentService } from './messaging-consent.service';
import { MetaTemplateService } from './meta-template.service';
import {
  OutboundMessageService,
  type DeliveryStatus,
} from './outbound-message.service';
import { explainMetaError, type MetaApiError } from './meta-graph';
import { maySendMessages, pickWhatsAppProvider } from './whatsapp-provider';
import { WhatsappMessagingService } from './whatsapp-messaging.service';
import { WhatsappConnectionService } from './whatsapp-connection.service';
import { RealtimeBus } from '../events/realtime.bus';
import {
  isLowCsat,
  lowScoreAlertBody,
  raiseRecoveryAlert,
} from '../communication/csat-recovery';
import { WhatsappAiService } from './whatsapp-ai.service';
import { WhatsappChatbot } from './whatsapp.chatbot';
import { normalizePhoneZA } from '../utils/phone.util';

import { ServiceService } from '../service/service.service';
import { AppointmentService } from '../appointment/appointment.service';
import { VisitService } from '../visit/visit.service';
import { TenantPaymentsService } from '../tenant-payments/tenant-payments.service';

/** Delivery states reported by a linked phone, as numbers or names. */
const PHONE_STATUS: Record<string, DeliveryStatus> = {
  '0': 'FAILED',
  ERROR: 'FAILED',
  '2': 'SENT',
  SERVER_ACK: 'SENT',
  '3': 'DELIVERED',
  DELIVERY_ACK: 'DELIVERED',
  '4': 'READ',
  READ: 'READ',
  '5': 'READ',
  PLAYED: 'READ',
};

const META_STATUS: Record<string, DeliveryStatus> = {
  sent: 'SENT',
  delivered: 'DELIVERED',
  read: 'READ',
  played: 'READ',
  failed: 'FAILED',
};

interface MetaStatus {
  id: string;
  status: string;
  timestamp?: string;
  biz_opaque_callback_data?: string;
  pricing?: { billable?: boolean; category?: string };
  errors?: MetaApiError[];
}

const MEDIA_LABELS: Record<string, string> = {
  image: 'Photo',
  video: 'Video',
  audio: 'Voice message',
  document: 'Document',
  sticker: 'Sticker',
  location: 'Location',
  contacts: 'Contact card',
};

@Injectable()
export class WhatsappService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    private prisma: PrismaService,
    private redisService: RedisService,
    private readonly whatsappLogger: WhatsappLogger,
    private readonly realtime: RealtimeBus,
    @Inject(forwardRef(() => ServiceService))
    private readonly serviceService: ServiceService,
    @Inject(forwardRef(() => AppointmentService))
    private readonly appointmentService: AppointmentService,
    @Inject(forwardRef(() => VisitService))
    private readonly visitService: VisitService,
    @Inject(forwardRef(() => TenantPaymentsService))
    private readonly tenantPaymentsService: TenantPaymentsService,
    private readonly whatsappAiService: WhatsappAiService,
    private readonly evo: WhatsappEvolutionClient,
    private readonly gateway: WhatsAppGatewayService,
    private readonly messaging: WhatsappMessagingService,
    private readonly connection: WhatsappConnectionService,
    private readonly consent: MessagingConsentService,
    private readonly outbound: OutboundMessageService,
    private readonly templates: MetaTemplateService,
  ) {}

  async onModuleInit() {
    this.logger.log(
      'WhatsappService initialized. Starting sync of WhatsApp instances...',
    );
    // We wait briefly to ensure Prisma and Redis are fully connected
    setTimeout(() => this.connection.syncAllInstances(), 5000);
  }

  @Cron('0 */5 * * * *')
  @SingleInstance('WhatsappService.handleCronSync', 280)
  async handleCronSync() {
    this.logger.debug(
      'Running background auto-recovery sync for WhatsApp instances...',
    );
    await this.connection.syncAllInstances();
  }

  async handleWebhook(instanceName: string, payload: any) {
    this.logger.debug(
      `Webhook received for ${instanceName}: event=${payload?.event}`,
    );
    this.whatsappLogger.logWebhook(instanceName, payload?.event, payload);

    // Save last webhook payload for quick debugging (1 hour)
    let retryKey: string | null = null;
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
              this.realtime.broadcastTenantUpdate(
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
              this.realtime.broadcastTenantUpdate(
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
            await this.connection.setPhoneConnected(instanceName, false);
            this.logger.warn(
              `WhatsApp disconnected (Hard Logout - ${statusCode}) for instance ${instanceName}`,
            );

            const tenant = await this.prisma.tenant.findFirst({
              where: { whatsappInstanceId: instanceName },
            });
            if (tenant) {
              await this.evo.logTenantEvent(tenant.id, 'DISCONNECTED', {
                reason: statusCode,
              });
              this.realtime.broadcastTenantUpdate(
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
              await this.evo.fetchEvo(
                `/instance/delete/${instanceName}`,
                'DELETE',
              );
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
              this.realtime.broadcastTenantUpdate(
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
          await this.connection.setPhoneConnected(instanceName, true);
          this.logger.log(`WhatsApp connected for instance ${instanceName}`);
          const tenant = await this.prisma.tenant.findFirst({
            where: { whatsappInstanceId: instanceName },
          });
          if (tenant) {
            this.realtime.broadcastTenantUpdate(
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
          const status = update?.update?.status ?? update?.status;
          if (messageId && status !== undefined && status !== null) {
            const mapped = PHONE_STATUS[String(status)];
            if (mapped) {
              const tenant = await this.prisma.tenant.findFirst({
                where: { whatsappInstanceId: instanceName },
              });
              if (tenant) {
                await this.evo.logTenantEvent(
                  tenant.id,
                  'MESSAGE_STATUS_UPDATE',
                  { messageId, status: mapped },
                );
                await this.outbound.applyReport({
                  tenantId: tenant.id,
                  providerMessageId: messageId,
                  status: mapped,
                  ...(mapped === 'FAILED'
                    ? {
                        errorReason: 'WhatsApp could not deliver this message.',
                      }
                    : {}),
                });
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

            this.realtime.broadcastTenantUpdate(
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

      if (
        !jid ||
        jid.includes('@g.us') ||
        jid.includes('@broadcast') ||
        jid.includes('status@broadcast')
      ) {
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
        retryKey = `webhook_processed:${messageId}`;
        await this.redisService.client.set(retryKey, '1', 'EX', 86400);
      }

      const phone = jid.split('@')[0];
      if (!phone) {
        this.logger.warn(`Could not extract phone from JID: ${jid}`);
        return { ignored: true };
      }

      const rawText = (this.evo.extractMessageText(message) || '').trim();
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

        this.realtime.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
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
                  botMutedUntil: new Date(
                    Date.now() + 7200 * 1000,
                  ).toISOString(),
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

      // STOP must work even when the plan has lapsed or the assistant is off.
      const consentAction = await this.answerConsentKeyword(
        tenant,
        phone,
        rawText,
        messageId,
      );
      // From here on a second run could book or answer twice.
      retryKey = null;
      if (consentAction) return { handled: true, action: consentAction };

      if (!maySendMessages(tenant)) {
        this.logger.warn(
          `Tenant ${tenant.id} subscription is ${tenant.subscriptions?.status || 'missing'} or expired. Ignoring incoming WhatsApp message from ${phone}.`,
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

            if (isLowCsat(rating)) {
              await raiseRecoveryAlert(
                this.prisma,
                {
                  tenantId: tenant.id,
                  customerPhone: phone,
                  visitId: pendingSurveyVisit.id,
                  body: lowScoreAlertBody(rating),
                },
                this.realtime,
              );
              replyMessage =
                "Thank you for your feedback. We are sorry your experience wasn't perfect. Our team has been notified and we will strive to do better next time.";
            } else {
              replyMessage = 'Thank you for your fantastic feedback!';
            }

            await this.gateway.reply(tenant.id, phone, replyMessage);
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

      this.realtime.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
        phone,
      });

      // 2) GATING FOR CHATBOT
      if (!tenant.chatbotEnabled) {
        this.logger.debug(`Chatbot disabled for tenant ${tenant.id}`);
        return { handled: true, action: 'logged_only' };
      }

      // 2a) Strict per-conversation rate limits in Redis: max 6 messages per 30 seconds
      const rateLimitKey = `ratelimit:chat:${tenant.id}:${phone}`;
      const currentRateCount =
        await this.redisService.client.incr(rateLimitKey);
      if (currentRateCount === 1) {
        await this.redisService.client.expire(rateLimitKey, 30);
      }
      if (currentRateCount > 6) {
        this.logger.warn(
          `Chat rate limit exceeded for ${phone} on tenant ${tenant.id} (${currentRateCount} msgs / 30s). Throttling bot reply.`,
        );
        return { handled: true, action: 'rate_limited' };
      }

      if (await this.consent.isOptedOut(tenant.id, phone))
        return { handled: true, action: 'opted_out_suppressed' };

      // 2b) Enforce 2-hour botMutedUntil human-handover lock
      const botMutedKey = `bot_muted:${tenant.id}:${phone}`;
      const isBotMuted = await this.redisService.client.get(botMutedKey);
      const upperMessageText = rawText.trim().toUpperCase();
      const isResetKeyword = ['MENU', 'BOT', 'START', 'RESET', '0'].includes(
        upperMessageText,
      );

      if (isBotMuted && !isResetKeyword) {
        this.logger.debug(
          `Chatbot response suppressed for customer ${phone}: human handover active (muted until 2-hour lock expires).`,
        );
        return { handled: true, action: 'bot_muted_human_mode' };
      } else if (isBotMuted && isResetKeyword) {
        await this.redisService.client.del(botMutedKey);
        this.logger.log(
          `Customer ${phone} resumed bot with keyword: ${upperMessageText}`,
        );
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

      const subMeta = (subscription?.metadata as any) || {};
      const customFeatures =
        (subMeta.customFeatures as Record<string, unknown>) || {};
      const effectiveFeatures = { ...(planFeatures || {}), ...customFeatures };
      const isTrial = subscription?.status === 'TRIAL';
      const isSuperAdminTenant =
        tenant.subdomain === 'superadmin' ||
        tenant.id === 'c1a6ab78-2b28-4e89-8d4e-1234567890ab';
      const hasChatbot =
        isSuperAdminTenant ||
        effectiveFeatures.whatsappChatbot === true ||
        (isTrial && effectiveFeatures.whatsappChatbot !== false);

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
            await this.messaging.sendPresence(
              instanceName,
              phone,
              'composing',
              1500,
            );
            await this.gateway.reply(tenant.id, jidToSend, textToSend);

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

            this.realtime.broadcastTenantUpdate(
              tenant.id,
              'NEW_INBOX_MESSAGE',
              {
                phone,
                conversationId: conversation.id,
              },
            );
          },
          async (jidToSend, listPayload: ListMessage) => {
            const res = await this.gateway.reply(
              tenant.id,
              jidToSend,
              listPayload,
            );
            if (!res.success)
              throw new Error(res.reason || 'Failed to send list message');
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

            this.realtime.broadcastTenantUpdate(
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
              await this.messaging.sendPresence(
                instanceName,
                phone,
                'composing',
                1800,
              );
              await this.gateway.reply(tenant.id, jidToSend, textToSend);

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

              this.realtime.broadcastTenantUpdate(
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
        this.realtime.broadcastTenantUpdate(tenant.id, 'HUMAN_HANDOVER_ALERT', {
          phone,
          conversationId: conversation.id,
          assignedAgentName: assignedName,
          assignedAgentId: cfg.fallbackAgentId || null,
          assignedAgentRole: assignedRole,
          requestedAt: new Date().toISOString(),
        });

        this.realtime.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
          phone,
          conversationId: conversation.id,
          isHumanPaused: true,
          assignedAgentName: assignedName,
          assignedAgentRole: assignedRole,
        });
      }

      return { handled: true, action: 'chatbot' };
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      this.logger.error(
        `Error handling webhook for instance ${instanceName}`,
        e,
      );
      if (retryKey) {
        await this.redisService.client.del(retryKey);
        throw e; // The queue tries again, so a STOP is never lost.
      }
      return { handled: false, error: errorMessage };
    }
  }

  async handleMetaIncomingWebhook(payload: any) {
    this.logger.debug('Processing Meta Cloud API incoming webhook payload');
    const entries = payload?.entry || [];

    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const value = change.value;
        if (
          change.field === 'message_template_status_update' ||
          change.field === 'template_category_update'
        ) {
          await this.templates.applyWebhook(String(entry.id || ''), value);
          continue;
        }
        if (change.field !== 'messages') continue;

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
          this.logger.warn(
            `No tenant mapped to Meta phone_number_id: ${phoneNumberId}`,
          );
          continue;
        }

        for (const status of (value?.statuses || []) as MetaStatus[]) {
          const mapped = META_STATUS[status.status];
          if (!mapped) continue;
          await this.outbound.applyReport({
            tenantId: tenant.id,
            messageId: status.biz_opaque_callback_data,
            providerMessageId: status.id,
            status: mapped,
            at: status.timestamp
              ? new Date(Number(status.timestamp) * 1000)
              : undefined,
            pricing: status.pricing,
            ...(mapped === 'FAILED'
              ? {
                  errorCode: String(status.errors?.[0]?.code ?? 'UNKNOWN'),
                  errorReason: explainMetaError(status.errors?.[0]),
                }
              : {}),
          });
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
            const isDup = await this.redisService.client.get(
              `webhook_processed:meta:${messageId}`,
            );
            if (isDup) {
              this.logger.debug(
                `Duplicate Meta webhook message ignored: ${messageId}`,
              );
              continue;
            }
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
          } else if (MEDIA_LABELS[msg.type]) {
            // Logged so staff see it, and because it opens the 24-hour window.
            rawText = msg[msg.type]?.caption || `[${MEDIA_LABELS[msg.type]}]`;
          }

          rawText = rawText.trim();
          if (!rawText) continue;

          this.logger.log(
            `[Meta WhatsApp Inbound] Tenant ${tenant.name || tenant.id} from ${cleanPhone}: "${rawText}"`,
          );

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

          const incoming = {
            tenantId: tenant.id,
            customerPhone: cleanPhone,
            conversationId: conversation.id,
            body: rawText,
            sender: 'CUSTOMER' as const,
            isRead: false,
          };
          if (messageId) {
            await this.prisma.message.upsert({
              where: { whatsappId: messageId },
              update: {},
              create: { ...incoming, whatsappId: messageId },
            });
          } else {
            await this.prisma.message.create({ data: incoming });
          }

          this.realtime.broadcastTenantUpdate(tenant.id, 'NEW_INBOX_MESSAGE', {
            phone: cleanPhone,
          });

          const consentAction = await this.answerConsentKeyword(
            tenant,
            cleanPhone,
            rawText,
          );
          // Only now: a failure above is tried again, so a STOP is never lost,
          // and from here on a second run could book or answer twice.
          if (messageId) {
            await this.redisService.client.set(
              `webhook_processed:meta:${messageId}`,
              '1',
              'EX',
              86400,
            );
          }
          if (consentAction) continue;

          if (!maySendMessages(tenant)) continue;

          // Messages held back until this customer wrote to us again.
          const held = await this.outbound.takeHeldMessages(
            tenant.id,
            normalizePhoneZA(cleanPhone),
          );
          for (const body of held)
            await this.gateway.reply(tenant.id, cleanPhone, body);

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
              if (isLowCsat(rating)) {
                await raiseRecoveryAlert(
                  this.prisma,
                  {
                    tenantId: tenant.id,
                    customerPhone: cleanPhone,
                    visitId: pendingReview.visitId,
                    body: lowScoreAlertBody(rating),
                  },
                  this.realtime,
                ).catch((e) =>
                  this.logger.error(`Low-score alert failed: ${e}`),
                );
              }
              await this.gateway.reply(
                tenant.id,
                cleanPhone,
                'Thank you for your rating! We appreciate your feedback.',
              );
              continue;
            }
          }

          // 3. Bot Processing
          if (
            !tenant.chatbotEnabled ||
            held.length > 0 ||
            (await this.consent.isOptedOut(tenant.id, cleanPhone))
          ) {
            continue;
          }

          // Check Rate Limit
          const rateKey = `ratelimit:chat:${tenant.id}:${cleanPhone}`;
          const currentCount = await this.redisService.client.incr(rateKey);
          if (currentCount === 1)
            await this.redisService.client.expire(rateKey, 30);
          if (currentCount > 6) {
            this.logger.warn(
              `Throttling bot for ${cleanPhone} on tenant ${tenant.id}`,
            );
            continue;
          }

          const bot = new WhatsappChatbot(
            this.prisma,
            async (jid: string, textToSend: string) => {
              const targetPhone = jid.split('@')[0] || cleanPhone;
              await this.gateway.reply(tenant.id, targetPhone, textToSend);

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

              this.realtime.broadcastTenantUpdate(
                tenant.id,
                'NEW_INBOX_MESSAGE',
                {
                  phone: cleanPhone,
                  conversationId: conversation.id,
                },
              );
            },
            async (jid: string, interactiveData: ListMessage) => {
              const targetPhone = jid.split('@')[0] || cleanPhone;
              const res = await this.gateway.reply(
                tenant.id,
                targetPhone,
                interactiveData,
              );
              if (!res.success)
                throw new Error(res.reason || 'Failed to send list message');

              await this.prisma.message.create({
                data: {
                  tenantId: tenant.id,
                  customerPhone: cleanPhone,
                  conversationId: conversation.id,
                  body: `[Interactive Menu]: ${interactiveData.title || interactiveData.description}`,
                  sender: 'SYSTEM',
                  isRead: true,
                },
              });

              this.realtime.broadcastTenantUpdate(
                tenant.id,
                'NEW_INBOX_MESSAGE',
                {
                  phone: cleanPhone,
                  conversationId: conversation.id,
                },
              );
            },
            this.serviceService,
            this.appointmentService,
            this.visitService,
            this.tenantPaymentsService,
          );

          const botResult = await bot.process(
            tenant,
            cleanPhone,
            cleanPhone,
            rawText,
          );

          if (!botResult.handled && (tenant.aiConfig as any)?.enabled) {
            await this.whatsappAiService.processMessage(
              tenant,
              cleanPhone,
              cleanPhone,
              rawText,
              async (recipientPhone: string, aiReplyText: string) => {
                await this.gateway.reply(
                  tenant.id,
                  recipientPhone,
                  aiReplyText,
                );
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

  /** Returns the action taken when the text was STOP or START, otherwise null. */
  private async answerConsentKeyword(
    tenant: { id: string; name: string },
    phone: string,
    text: string,
    phoneMessageId?: string,
  ): Promise<string | null> {
    const consent = await this.consent.handleKeyword(tenant, phone, text);
    if (!consent) return null;
    if (phoneMessageId)
      await this.logCustomerMessage(tenant.id, phone, text, phoneMessageId);
    await this.gateway
      .reply(tenant.id, phone, consent.reply)
      .catch(() => undefined);
    return consent.action;
  }

  private async logCustomerMessage(
    tenantId: string,
    phone: string,
    body: string,
    whatsappId: string,
  ) {
    const conversation = await this.prisma.customerConversation.upsert({
      where: { tenantId_customerPhone: { tenantId, customerPhone: phone } },
      update: { lastMessageAt: new Date() },
      create: { tenantId, customerPhone: phone, status: 'OPEN' },
    });
    await this.prisma.message.create({
      data: {
        tenantId,
        customerPhone: phone,
        conversationId: conversation.id,
        body,
        sender: 'CUSTOMER',
        isRead: true,
        whatsappId,
      },
    });
  }

  // ---- Delegates -----------------------------------------------------------
  // Connection, sending and Evolution plumbing live in their own services;
  // these keep the existing WhatsappService API for controllers and other modules.

  logTenantEvent(
    ...args: Parameters<WhatsappEvolutionClient['logTenantEvent']>
  ) {
    return this.evo.logTenantEvent(...args);
  }

  getTenantLogs(...args: Parameters<WhatsappEvolutionClient['getTenantLogs']>) {
    return this.evo.getTenantLogs(...args);
  }

  getDebugKey(...args: Parameters<WhatsappEvolutionClient['getDebugKey']>) {
    return this.evo.getDebugKey(...args);
  }

  fetchEvo(...args: Parameters<WhatsappEvolutionClient['fetchEvo']>) {
    return this.evo.fetchEvo(...args);
  }

  setWebhook(...args: Parameters<WhatsappEvolutionClient['setWebhook']>) {
    return this.evo.setWebhook(...args);
  }

  extractMessageText(
    ...args: Parameters<WhatsappEvolutionClient['extractMessageText']>
  ) {
    return this.evo.extractMessageText(...args);
  }

  /** Plain-text send for callers that only know the workspace and the number. */
  sendToTenant(
    tenantId: string,
    to: string,
    body: string,
    options: Omit<WhatsAppSendOptions, 'tenantId' | 'to' | 'body'> = {},
  ): Promise<WhatsAppSendResult> {
    return this.gateway.send({ ...options, tenantId, to, body });
  }

  /** Older callers know the linked phone's name rather than the workspace. */
  async sendMessage(
    instanceName: string,
    to: string,
    body: string,
  ): Promise<WhatsAppSendResult> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { whatsappInstanceId: instanceName },
      select: { id: true },
    });
    if (!tenant)
      return {
        success: false,
        provider: 'NONE',
        error: 'WHATSAPP_NOT_CONFIGURED',
        reason: 'WhatsApp is not connected for this workspace.',
      };
    return this.gateway.send({ tenantId: tenant.id, to, body });
  }

  sendMediaToTenant(
    tenantId: string,
    to: string,
    base64: string,
    mediaType = 'image',
    caption = '',
    fileName?: string,
    options: Pick<WhatsAppSendOptions, 'kind' | 'alreadyEmailed'> = {},
  ): Promise<WhatsAppSendResult> {
    return this.gateway.send({
      ...options,
      tenantId,
      to,
      body: caption,
      media: { base64, mediaType, caption, fileName },
    });
  }

  async testMessage(tenantId: string, phone: string, message?: string) {
    const result = await this.gateway.send({
      tenantId,
      to: phone,
      body: message || 'This is a test message. WhatsApp is set up correctly.',
      kind: 'test',
    });
    if (!result.success)
      throw new HttpException(
        result.reason || 'The test message could not be sent.',
        HttpStatus.BAD_REQUEST,
      );
    return { success: true };
  }

  updateMessageWhatsappId(
    ...args: Parameters<WhatsappMessagingService['updateMessageWhatsappId']>
  ) {
    return this.messaging.updateMessageWhatsappId(...args);
  }

  deleteMessage(
    ...args: Parameters<WhatsappMessagingService['deleteMessage']>
  ) {
    return this.messaging.deleteMessage(...args);
  }

  findChatMessages(
    ...args: Parameters<WhatsappMessagingService['findChatMessages']>
  ) {
    return this.messaging.findChatMessages(...args);
  }

  syncAllInstances(
    ...args: Parameters<WhatsappConnectionService['syncAllInstances']>
  ) {
    return this.connection.syncAllInstances(...args);
  }

  getCachedQr(...args: Parameters<WhatsappConnectionService['getCachedQr']>) {
    return this.connection.getCachedQr(...args);
  }

  connect(...args: Parameters<WhatsappConnectionService['connect']>) {
    return this.connection.connect(...args);
  }

  generatePairingCode(
    ...args: Parameters<WhatsappConnectionService['generatePairingCode']>
  ) {
    return this.connection.generatePairingCode(...args);
  }

  disconnect(...args: Parameters<WhatsappConnectionService['disconnect']>) {
    return this.connection.disconnect(...args);
  }

  status(...args: Parameters<WhatsappConnectionService['status']>) {
    return this.connection.status(...args);
  }

  saveChatbotSettings(
    ...args: Parameters<WhatsappConnectionService['saveChatbotSettings']>
  ) {
    return this.connection.saveChatbotSettings(...args);
  }

  generateValidationCode(
    ...args: Parameters<WhatsappConnectionService['generateValidationCode']>
  ) {
    return this.connection.generateValidationCode(...args);
  }

  connectWithValidationCode(
    ...args: Parameters<WhatsappConnectionService['connectWithValidationCode']>
  ) {
    return this.connection.connectWithValidationCode(...args);
  }
}
