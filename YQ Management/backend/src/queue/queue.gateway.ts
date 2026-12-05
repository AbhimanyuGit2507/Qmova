import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OnEvent } from '@nestjs/event-emitter';
import { DomainEvents, RealtimeBroadcastEvent } from '../events/domain-events';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Real-time gateway.
 *
 * SECURITY MODEL
 * - Every connection is authenticated opportunistically from its handshake
 *   (auth.token, Authorization header, or the `token` cookie).
 * - PRIVATE rooms (`tenant_<id>`, `queue_<id>`) receive full operational
 *   payloads and may only be joined by an authenticated principal of that
 *   tenant (or a SUPER_ADMIN).
 * - PUBLIC rooms (`tenant_public_<id>`, `queue_public_<id>`) serve
 *   unauthenticated screens (TV, kiosk, public displays, customer status).
 *   They receive only an allow-list of display events, with payloads reduced
 *   to display-safe fields and customer names shaped by the tenant's
 *   TV privacy setting.
 * - Visit rooms require the visit's opaque accessToken, or staff of the
 *   visit's tenant.
 */

interface SocketPrincipal {
  tenantId: string | null;
  role: string | null;
}

const PUBLIC_EVENTS = new Set([
  'queue_status_changed',
  'visit_created',
  'visit_called',
  'VISIT_CALLED',
  'visit_started',
  'VISIT_STARTED',
  'visit_checked_in',
  'visit_completed',
  'visit_missed',
  'visit_cancelled',
  'visit_updated',
  'visit_step_activated',
  'visit_step_completed',
  'visit_step_updated',
  'step_activated',
  'token_joined',
  'token_serving',
  'token_completed',
  'token_missed',
]);

const PUBLIC_FIELDS = [
  'visitId',
  'id',
  'displayId',
  'queueId',
  'queueName',
  'serviceId',
  'serviceName',
  'resourceName',
  'locationId',
  'status',
  'currentState',
  'state',
  'stepId',
  'stepName',
  'calledAt',
  'timestamp',
  'position',
];

type TvPrivacyMode = 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY';

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
export class QueueGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit
{
  @WebSocketServer() server: Server;
  private logger: Logger = new Logger(QueueGateway.name);
  private privacyCache = new Map<
    string,
    { mode: TvPrivacyMode; expires: number }
  >();

  constructor(
    private readonly redisService: RedisService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  onModuleInit() {
    // RedisIoAdapter handles scaling automatically via Socket.io Redis adapter.
  }

  handleConnection(client: Socket) {
    // Room-join messages can arrive before this lookup finishes (clients
    // join right on 'connect'), so handlers await this promise rather than
    // reading a principal that may not be set yet.
    client.data.principalReady = this.resolvePrincipal(client).then((p) => {
      client.data.principal = p;
      return p;
    });
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Client disconnected: ${client.id}`);
  }

  // ---------------------------------------------------------------------
  // Authentication
  // ---------------------------------------------------------------------

  private extractToken(client: Socket): string | null {
    const auth = client.handshake?.auth as any;
    if (auth?.token && typeof auth.token === 'string') return auth.token;

    const header = client.handshake?.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice(7);
    }

    const cookie = client.handshake?.headers?.cookie;
    if (cookie) {
      for (const part of cookie.split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === 'token') return decodeURIComponent(v.join('='));
      }
    }
    return null;
  }

  private async resolvePrincipal(client: Socket): Promise<SocketPrincipal> {
    const anonymous: SocketPrincipal = { tenantId: null, role: null };
    const token = this.extractToken(client);
    if (!token) return anonymous;

    try {
      const payload: any = this.jwtService.verify(token);
      if (payload?.jti) {
        const blocked = await this.redisService.client
          .get(`blocklist:${payload.jti}`)
          .catch(() => null);
        if (blocked) return anonymous;
      }

      if (payload?.isDeskToken) {
        const staff = await this.prisma.staff.findUnique({
          where: { id: payload.staffId },
          select: { tenantId: true, deskToken: true },
        });
        if (
          !staff ||
          !staff.deskToken ||
          staff.deskToken !== payload.deskToken
        ) {
          return anonymous;
        }
        return { tenantId: staff.tenantId, role: 'STAFF' };
      }

      if (!payload?.sub) return anonymous;
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { tenantId: true, role: true },
      });
      if (!user) return anonymous;
      return { tenantId: user.tenantId ?? null, role: String(user.role) };
    } catch {
      return anonymous;
    }
  }

  private async principal(client: Socket): Promise<SocketPrincipal> {
    const anonymous: SocketPrincipal = { tenantId: null, role: null };
    if (client.data?.principal) return client.data.principal;
    if (client.data?.principalReady) {
      return (await client.data.principalReady) || anonymous;
    }
    return anonymous;
  }

  private async canAccessTenant(
    client: Socket,
    tenantId: string,
  ): Promise<boolean> {
    const p = await this.principal(client);
    return (
      p.role === 'SUPER_ADMIN' || (!!p.tenantId && p.tenantId === tenantId)
    );
  }

  // ---------------------------------------------------------------------
  // Room membership
  // ---------------------------------------------------------------------

  @SubscribeMessage('joinQueueRoom')
  async handleJoinQueueRoom(
    @MessageBody() queueId: string,
    @ConnectedSocket() client: Socket,
  ) {
    if (typeof queueId !== 'string' || !queueId) {
      return { event: 'error', data: 'Invalid queue' };
    }
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId },
      select: { tenantId: true },
    });
    if (!queue) return { event: 'error', data: 'Unknown queue' };

    const room = (await this.canAccessTenant(client, queue.tenantId))
      ? `queue_${queueId}`
      : `queue_public_${queueId}`;
    client.join(room);
    return { event: 'joinedRoom', data: room };
  }

  @SubscribeMessage('joinTenantRoom')
  async handleJoinTenantRoom(
    @MessageBody() tenantId: string,
    @ConnectedSocket() client: Socket,
  ) {
    if (typeof tenantId !== 'string' || !tenantId) {
      return { event: 'error', data: 'Invalid tenant' };
    }
    const room = (await this.canAccessTenant(client, tenantId))
      ? `tenant_${tenantId}`
      : `tenant_public_${tenantId}`;
    client.join(room);
    return { event: 'joinedRoom', data: room };
  }

  /**
   * Customers subscribe with { visitId, accessToken }. Staff of the visit's
   * tenant may subscribe with the visitId alone.
   */
  @SubscribeMessage('subscribeToVisit')
  async handleSubscribeToVisit(
    @MessageBody() data: { visitId: string; accessToken?: string } | string,
    @ConnectedSocket() client: Socket,
  ) {
    const visitId = typeof data === 'string' ? data : data?.visitId;
    const accessToken =
      typeof data === 'string' ? undefined : data?.accessToken;
    if (!visitId) return { event: 'error', data: 'Invalid visit' };

    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      select: { id: true, tenantId: true, accessToken: true },
    });

    const authorized =
      !!visit &&
      ((accessToken && visit.accessToken === accessToken) ||
        (await this.canAccessTenant(client, visit.tenantId)));

    if (!authorized) {
      client.emit('error', { message: 'Unauthorized for this visit' });
      this.logger.warn(`Rejected subscribeToVisit for visitId=${visitId}`);
      return { event: 'error', data: 'Unauthorized' };
    }

    client.join(`visit_${visitId}`);
    return { event: 'joinedRoom', data: `visit_${visitId}` };
  }

  // ---------------------------------------------------------------------
  // Broadcasting
  // ---------------------------------------------------------------------

  private async getPrivacyMode(tenantId: string): Promise<TvPrivacyMode> {
    const cached = this.privacyCache.get(tenantId);
    if (cached && cached.expires > Date.now()) return cached.mode;
    let mode: TvPrivacyMode = 'MASKED_NAME';
    try {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { customerExperience: true, strictPrivacyMode: true },
      });
      const configured = (tenant?.customerExperience as any)?.tvPrivacyMode;
      mode =
        configured === 'FULL_NAME' ||
        configured === 'MASKED_NAME' ||
        configured === 'TICKET_ONLY'
          ? configured
          : tenant?.strictPrivacyMode
            ? 'TICKET_ONLY'
            : 'FULL_NAME';
    } catch {
      mode = 'TICKET_ONLY';
    }
    this.privacyCache.set(tenantId, { mode, expires: Date.now() + 60_000 });
    return mode;
  }

  private shapeName(name: unknown, mode: TvPrivacyMode): string | undefined {
    if (typeof name !== 'string' || !name.trim() || mode === 'TICKET_ONLY') {
      return undefined;
    }
    if (mode === 'FULL_NAME') return name;
    const [first, ...rest] = name.trim().split(/\s+/);
    const last = rest.pop();
    return last ? `${first} ${last.charAt(0)}.` : first;
  }

  private toPublicPayload(payload: any, mode: TvPrivacyMode): any {
    if (!payload || typeof payload !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const key of PUBLIC_FIELDS) {
      if (payload[key] !== undefined && typeof payload[key] !== 'object') {
        out[key] = payload[key];
      }
    }
    const name = this.shapeName(
      payload.customerName ?? payload.customer?.name,
      mode,
    );
    if (name) out.customerName = name;
    return out;
  }

  private async emitPublic(
    room: string,
    tenantId: string | undefined,
    event: string,
    payload: any,
  ) {
    if (!PUBLIC_EVENTS.has(event)) return;
    const mode = tenantId ? await this.getPrivacyMode(tenantId) : 'TICKET_ONLY';
    this.server.to(room).emit(event, this.toPublicPayload(payload, mode));
  }

  broadcastQueueUpdate(queueId: string, event: string, payload: any) {
    this.server.to(`queue_${queueId}`).emit(event, payload);
    void this.emitPublic(
      `queue_public_${queueId}`,
      payload?.tenantId,
      event,
      payload,
    ).catch(() => undefined);
  }

  broadcastTenantUpdate(tenantId: string, event: string, payload: any) {
    this.server.to(`tenant_${tenantId}`).emit(event, payload);
    void this.emitPublic(
      `tenant_public_${tenantId}`,
      tenantId,
      event,
      payload,
    ).catch(() => undefined);
  }

  broadcastVisitUpdate(visitId: string, event: string, payload: any) {
    this.server.to(`visit_${visitId}`).emit(event, payload);
  }

  // Producers emit via RealtimeBus instead of importing this gateway. A
  // broadcast failure must never reach the emitting service.
  @OnEvent(DomainEvents.RealtimeQueue)
  onRealtimeQueue(e: RealtimeBroadcastEvent) {
    this.safely(() => this.broadcastQueueUpdate(e.target, e.event, e.payload));
  }

  @OnEvent(DomainEvents.RealtimeTenant)
  onRealtimeTenant(e: RealtimeBroadcastEvent) {
    this.safely(() => this.broadcastTenantUpdate(e.target, e.event, e.payload));
  }

  @OnEvent(DomainEvents.RealtimeVisit)
  onRealtimeVisit(e: RealtimeBroadcastEvent) {
    this.safely(() => this.broadcastVisitUpdate(e.target, e.event, e.payload));
  }

  private safely(fn: () => void) {
    try {
      fn();
    } catch (err) {
      this.logger.warn(
        `Realtime broadcast failed: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
