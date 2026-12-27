import { resolveTvPrivacyMode } from '../common/privacy.util';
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
import {
  AccessChangedEvent,
  DomainEvents,
  RealtimeBroadcastEvent,
  RealtimePeopleEvent,
} from '../events/domain-events';
import { mayUseSession } from '../common/platform-origin';
import { deskScope } from '../membership/desk-scope';
import {
  getBranchScope,
  resolveBranchScope,
  type BranchScope,
} from '../membership/branch-scope.util';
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
 * - Someone limited to some branches joins `tenant_<id>_at_<branch>` for each
 *   of them instead of the tenant room, plus `tenant_<id>_limited`, which gets
 *   events that name no branch, reduced to ids.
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
  /** Account id, and the staff profile id when there is one. */
  people: string[];
  scope: BranchScope;
}

const MANAGERIAL_ROLES = new Set(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']);

const NOBODY: SocketPrincipal = {
  tenantId: null,
  role: null,
  people: [],
  scope: getBranchScope(null),
};

/** Ids that tell a screen what to load again. Loading checks the branch. */
const REDRAW_FIELDS = [
  'visitId',
  'queueId',
  'status',
  'messageId',
  'state',
  'instanceName',
];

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
    this.logger.debug(`Client connected: ${client.id}`);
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
    if (cookie && mayUseSession(client.handshake.headers.origin)) {
      for (const part of cookie.split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === 'token') return decodeURIComponent(v.join('='));
      }
    }
    return null;
  }

  private async resolvePrincipal(client: Socket): Promise<SocketPrincipal> {
    const anonymous = NOBODY;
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
          select: {
            tenantId: true,
            deskToken: true,
            userId: true,
            email: true,
            locationId: true,
          },
        });
        if (
          !staff ||
          !staff.deskToken ||
          staff.deskToken !== payload.deskToken
        ) {
          return anonymous;
        }
        const scope = await deskScope(this.prisma, staff);
        if (!scope) return anonymous;
        return {
          tenantId: staff.tenantId,
          role: 'STAFF',
          people: [payload.staffId, staff.userId].filter(Boolean),
          scope,
        };
      }

      if (!payload?.sub) return anonymous;
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          tenantId: true,
          role: true,
          email: true,
          allowedLocationIds: true,
          allowedServiceIds: true,
          memberships: true,
        },
      });
      if (!user) return anonymous;
      const membership = user.memberships?.find(
        (m) => m.tenantId === user.tenantId,
      );
      if (membership?.status === 'SUSPENDED' && user.role !== 'SUPER_ADMIN')
        return anonymous;
      const people = [payload.sub];
      let scope = resolveBranchScope({ ...user, membership });
      if (user.role === 'STAFF' && scope.all && user.tenantId) {
        // As at sign-in: a profile at one branch limits its account to it.
        const staff = await this.prisma.staff.findFirst({
          where: {
            tenantId: user.tenantId,
            OR: [{ userId: payload.sub }, { email: user.email }],
          },
          select: { id: true, locationId: true },
        });
        if (staff) people.push(staff.id);
        if (staff?.locationId)
          scope = { ...scope, all: false, locationIds: [staff.locationId] };
      }
      return {
        tenantId: user.tenantId ?? null,
        role: String(user.role),
        people,
        scope,
      };
    } catch {
      return anonymous;
    }
  }

  /** Looked up on every join, so a changed or ended access counts at once. */
  private async insider(
    client: Socket,
    tenantId: string,
  ): Promise<SocketPrincipal | null> {
    const p = await this.resolvePrincipal(client);
    const inside =
      p.role === 'SUPER_ADMIN' || (!!p.tenantId && p.tenantId === tenantId);
    return inside ? p : null;
  }

  /** Staff of the business who work at this branch. No branch: shared. */
  private async canAccess(
    client: Socket,
    record: { tenantId: string; locationId: string | null },
  ): Promise<boolean> {
    const p = await this.insider(client, record.tenantId);
    if (!p) return false;
    const { scope } = p;
    return (
      scope.all ||
      !record.locationId ||
      scope.locationIds.includes(record.locationId)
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
      select: { tenantId: true, locationId: true },
    });
    if (!queue) return { event: 'error', data: 'Unknown queue' };

    const room = (await this.canAccess(client, queue))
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
    const p = await this.insider(client, tenantId);
    const rooms = !p
      ? [`tenant_public_${tenantId}`]
      : p.scope.all
        ? [`tenant_${tenantId}`]
        : [
            `tenant_${tenantId}_limited`,
            ...p.scope.locationIds.map((id) => `tenant_${tenantId}_at_${id}`),
          ];
    client.join([
      ...rooms,
      ...(p?.people ?? []).map((id) => `person_${id}`),
      ...(MANAGERIAL_ROLES.has(p?.role ?? '')
        ? [`tenant_${tenantId}_managers`]
        : []),
    ]);
    return { event: 'joinedRoom', data: rooms[0] };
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
      select: {
        id: true,
        tenantId: true,
        locationId: true,
        accessToken: true,
      },
    });

    const authorized =
      !!visit &&
      ((accessToken && visit.accessToken === accessToken) ||
        (await this.canAccess(client, visit)));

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
        select: {
          customerExperience: true,
          strictPrivacyMode: true,
          businessType: true,
        },
      });
      mode = resolveTvPrivacyMode(tenant);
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
    if (typeof payload?.locationId === 'string') {
      this.server
        .to(`tenant_${tenantId}_at_${payload.locationId}`)
        .emit(event, payload);
    } else {
      this.server
        .to(`tenant_${tenantId}_limited`)
        .emit(event, this.toRedraw(payload));
    }
    void this.emitPublic(
      `tenant_public_${tenantId}`,
      tenantId,
      event,
      payload,
    ).catch(() => undefined);
  }

  private toRedraw(payload: any): Record<string, unknown> {
    return Object.fromEntries(
      REDRAW_FIELDS.filter((key) => typeof payload?.[key] === 'string').map(
        (key) => [key, payload[key]],
      ),
    );
  }

  /** Someone's pages, branches or role changed: their screens join again. */
  @OnEvent(DomainEvents.AccessChanged)
  onAccessChanged({ people }: AccessChangedEvent) {
    if (!people.length) return;
    this.safely(() => {
      const theirs = people.map((id) => `person_${id}`);
      this.server.to(theirs).emit('access_changed', {});
      this.server.in(theirs).disconnectSockets();
    });
  }

  @OnEvent(DomainEvents.RealtimePeople)
  onRealtimePeople(e: RealtimePeopleEvent) {
    const { everyone, managers, userIds = [] } = e.audience;
    const tenant = `tenant_${e.tenantId}`;
    const rooms = [
      ...(everyone ? [tenant, `${tenant}_limited`] : []),
      ...(managers ? [`${tenant}_managers`] : []),
      ...userIds.filter(Boolean).map((id) => `person_${id}`),
    ];
    if (rooms.length)
      this.safely(() => this.server.to(rooms).emit(e.event, e.payload));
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
