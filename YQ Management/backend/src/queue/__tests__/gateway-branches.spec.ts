import { QueueGateway } from '../queue.gateway';
import {
  AccessChangedEvent,
  RealtimePeopleEvent,
} from '../../events/domain-events';

const people: Record<string, object> = {
  owner: { role: 'OWNER', memberships: [] },
  north: {
    role: 'MANAGER',
    memberships: [
      {
        tenantId: 't',
        status: 'ACTIVE',
        scope: 'SELECTED',
        locationIds: ['north'],
      },
    ],
  },
  gone: {
    role: 'MANAGER',
    memberships: [
      { tenantId: 't', status: 'SUSPENDED', scope: 'ALL_BRANCHES' },
    ],
  },
  doctor: { role: 'STAFF', memberships: [] },
};

const setup = () => {
  const sent: { rooms: string[]; event: string; payload: any }[] = [];
  const disconnectSockets = jest.fn();
  const gateway = new QueueGateway(
    { client: { get: jest.fn().mockResolvedValue(null) } } as never,
    {
      user: {
        findUnique: jest.fn(({ where }: any) =>
          Promise.resolve({
            tenantId: 't',
            email: 'x',
            allowedLocationIds: [],
            allowedServiceIds: [],
            ...people[where.id],
          }),
        ),
      },
      staff: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'profile', locationId: 'south' }),
      },
      queue: {
        findUnique: jest.fn(({ where }: any) =>
          Promise.resolve({ tenantId: 't', locationId: where.id }),
        ),
      },
    } as never,
    { verify: (token: string) => ({ sub: token }) } as never,
  );
  (gateway as any).server = {
    to: (rooms: string | string[]) => ({
      emit: (event: string, payload: any) =>
        sent.push({ rooms: [rooms].flat(), event, payload }),
    }),
    in: () => ({ disconnectSockets }),
  };
  const socket = (token?: string) => {
    const rooms = new Set<string>();
    return {
      rooms,
      data: {},
      handshake: { auth: token ? { token } : {}, headers: {} },
      join: (names: string | string[]) =>
        [names].flat().forEach((n) => rooms.add(n)),
    } as any;
  };
  const roomsOf = async (token?: string) => {
    const client = socket(token);
    await gateway.handleJoinTenantRoom('t', client);
    return [...client.rooms].sort();
  };
  return { gateway, sent, roomsOf, socket, disconnectSockets };
};

describe('live updates by branch', () => {
  it('puts everyone in the rooms of their branches only', async () => {
    const { roomsOf } = setup();
    expect(await roomsOf('owner')).toEqual([
      'person_owner',
      'tenant_t',
      'tenant_t_managers',
    ]);
    expect(await roomsOf('north')).toEqual([
      'person_north',
      'tenant_t_at_north',
      'tenant_t_limited',
      'tenant_t_managers',
    ]);
    expect(await roomsOf('doctor')).toEqual([
      'person_doctor',
      'person_profile',
      'tenant_t_at_south',
      'tenant_t_limited',
    ]);
    expect(await roomsOf('gone')).toEqual(['tenant_public_t']);
    expect(await roomsOf()).toEqual(['tenant_public_t']);
  });

  it('sends an update to its own branch, and only ids when it names none', () => {
    const { gateway, sent } = setup();
    gateway.broadcastTenantUpdate('t', 'APPOINTMENT_CREATED', {
      locationId: 'north',
      customerName: 'Nia',
    });
    const toLimited = () =>
      sent.filter(({ rooms }) => rooms.some((r) => /_at_|_limited/.test(r)));
    expect(toLimited().map((s) => s.rooms)).toEqual([['tenant_t_at_north']]);
    sent.length = 0;
    gateway.broadcastTenantUpdate('t', 'NEW_INBOX_MESSAGE', {
      phone: '+27821234567',
      messageId: 'm',
    });
    expect(toLimited()).toEqual([
      {
        rooms: ['tenant_t_limited'],
        event: 'NEW_INBOX_MESSAGE',
        payload: { messageId: 'm' },
      },
    ]);
  });

  it('gives a direct message to the two people in it', () => {
    const { gateway, sent } = setup();
    gateway.onRealtimePeople(
      new RealtimePeopleEvent('t', { userIds: ['a', null] }, 'X', {}),
    );
    gateway.onRealtimePeople(new RealtimePeopleEvent('t', {}, 'X', {}));
    expect(sent.map((s) => s.rooms)).toEqual([['person_a']]);
  });

  it('starts over when access changes', () => {
    const { gateway, sent, disconnectSockets } = setup();
    gateway.onAccessChanged(new AccessChangedEvent(['a']));
    expect(sent[0]).toMatchObject({
      rooms: ['person_a'],
      event: 'access_changed',
    });
    expect(disconnectSockets).toHaveBeenCalled();
  });
});
