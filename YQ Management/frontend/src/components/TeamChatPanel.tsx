import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MessageSquare, Send, Shield, Ticket, Users, User as UserIcon } from 'lucide-react';
import { Badge, Button, EmptyState, Skeleton, fieldBase } from '@/components/ui';
import { cn } from '@/lib/utils';
import { fetchApi } from '../lib/api';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketProvider';

export type InternalChannel = 'MANAGERS' | 'TEAM' | 'DIRECT';

export interface InternalMessageItem {
  id: string;
  tenantId: string;
  senderId?: string | null;
  senderName: string;
  senderRole: string;
  recipientId?: string | null;
  recipientName?: string | null;
  channel: InternalChannel;
  visitId?: string | null;
  visit?: {
    id: string;
    displayId?: string | null;
    customerName?: string | null;
    serviceName?: string | null;
  } | null;
  body: string;
  readByIds: string[];
  createdAt: string;
}

interface TeamChatPanelProps {
  /** Current visit focused in My Desk (optional). Allows staff to attach ticket context. */
  activeVisit?: AnyFixMe | null;
  /** Callback when a user clicks a ticket pill inside a message. */
  onSelectVisitId?: (visitId: string) => void;
  /** Optional header actions (e.g. drawer close button). */
  headerActions?: React.ReactNode;
  className?: string;
}

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Front Desk',
  STAFF: 'Staff',
};

export const TeamChatPanel: React.FC<TeamChatPanelProps> = ({
  activeVisit,
  onSelectVisitId,
  headerActions,
  className,
}) => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const queryClient = useQueryClient();

  const myUserId =
    (user as { id?: string; userId?: string } | null)?.id ||
    (user as { userId?: string } | null)?.userId ||
    '';

  const [channel, setChannel] = useState<InternalChannel>('MANAGERS');
  const [peerId, setPeerId] = useState<string>('');
  const [draft, setDraft] = useState('');
  const [attachTicket, setAttachTicket] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { data: teamMembers = [], isError: peersFailed } = useQuery<Array<{ id: string; name: string | null; role: string }>>({
    queryKey: ['internal-messages', 'peers'],
    queryFn: async () => {
      const list = await fetchApi('/users');
      return Array.isArray(list) ? list : [];
    },
    enabled: Boolean(user),
    staleTime: 60000,
  });

  const peers = useMemo(
    () =>
      teamMembers.filter(
        (m) => m.id && m.id !== myUserId && !(m as AnyFixMe).isInvite,
      ),
    [teamMembers, myUserId],
  );

  const activePeerId =
    channel === 'DIRECT' ? peerId || peers[0]?.id || '' : undefined;

  const {
    data: messages = [],
    isPending,
    isError,
    refetch,
  } = useQuery<InternalMessageItem[]>({
    queryKey: ['internal-messages', channel, activePeerId ?? null],
    queryFn: async () => {
      if (channel === 'DIRECT' && !activePeerId) return [];
      const params = new URLSearchParams({ channel });
      if (activePeerId) params.set('peerId', activePeerId);
      const res = await fetchApi(`/internal-messages?${params.toString()}`);
      return Array.isArray(res) ? res : [];
    },
    enabled: Boolean(user) && (channel !== 'DIRECT' || Boolean(activePeerId)),
  });

  // Refresh instantly on Socket.IO INTERNAL_MESSAGE events
  useEffect(() => {
    if (!socket) return;
    const onMessage = () => {
      void queryClient.invalidateQueries({ queryKey: ['internal-messages'] });
    };
    socket.on('INTERNAL_MESSAGE', onMessage);
    return () => {
      socket.off('INTERNAL_MESSAGE', onMessage);
    };
  }, [socket, queryClient]);

  // Mark currently viewed thread as read
  useEffect(() => {
    if (!user || messages.length === 0) return;
    const hasUnread = messages.some(
      (m) => m.senderId !== myUserId && !(m.readByIds || []).includes(myUserId),
    );
    if (!hasUnread) return;
    void fetchApi('/internal-messages/read', {
      method: 'POST',
      body: JSON.stringify({
        channel,
        ...(activePeerId ? { peerId: activePeerId } : {}),
      }),
    })
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: ['internal-messages', 'unread-count'] });
      })
      .catch(() => undefined);
  }, [messages, myUserId, channel, activePeerId, user, queryClient]);

  useEffect(() => {
    // Only the messages scroll: scrollIntoView would drag the whole page along.
    const list = bottomRef.current?.parentElement;
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [messages.length, channel, activePeerId]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (channel === 'DIRECT' && !activePeerId) {
      toast.error('Select a teammate first');
      return;
    }

    setSending(true);
    try {
      await fetchApi('/internal-messages', {
        method: 'POST',
        body: JSON.stringify({
          body: text,
          channel,
          ...(channel === 'DIRECT' && activePeerId ? { recipientId: activePeerId } : {}),
          ...(attachTicket && activeVisit?.id ? { visitId: activeVisit.id } : {}),
        }),
      });
      setDraft('');
      setAttachTicket(false);
      await queryClient.invalidateQueries({ queryKey: ['internal-messages'] });
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={cn(
        'flex h-full flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm overflow-hidden',
        className,
      )}
    >
      {/* Header + Channel Switcher */}
      <div className="shrink-0 border-b border-border px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="size-4 text-primary" />
            <h3 className="text-sm font-bold text-on-surface">Team chat</h3>
          </div>
          {headerActions}
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-container-low p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setChannel('MANAGERS')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1 rounded-md px-2 py-1.5 transition-colors',
              channel === 'MANAGERS'
                ? 'bg-card text-primary shadow-xs font-semibold'
                : 'text-on-surface-variant hover:text-on-surface',
            )}
          >
            <Shield className="size-3" />
            <span>Front desk</span>
          </button>
          <button
            type="button"
            onClick={() => setChannel('TEAM')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1 rounded-md px-2 py-1.5 transition-colors',
              channel === 'TEAM'
                ? 'bg-card text-primary shadow-xs font-semibold'
                : 'text-on-surface-variant hover:text-on-surface',
            )}
          >
            <Users className="size-3" />
            <span>Everyone</span>
          </button>
          <button
            type="button"
            onClick={() => setChannel('DIRECT')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1 rounded-md px-2 py-1.5 transition-colors',
              channel === 'DIRECT'
                ? 'bg-card text-primary shadow-xs font-semibold'
                : 'text-on-surface-variant hover:text-on-surface',
            )}
          >
            <UserIcon className="size-3" />
            <span>One person</span>
          </button>
        </div>

        {channel === 'DIRECT' && (
          <select
            value={activePeerId || ''}
            onChange={(e) => setPeerId(e.target.value)}
            aria-label="Select teammate"
            className={cn(fieldBase, 'h-8 w-full text-xs')}
          >
            {peers.length === 0 ? (
              <option value="">{peersFailed ? 'Could not load your team' : 'No other active teammates'}</option>
            ) : (
              peers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || 'Team Member'} ({ROLE_LABEL[p.role] || p.role})
                </option>
              ))
            )}
          </select>
        )}
      </div>

      {/* Messages Stream */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 space-y-2.5 bg-canvas/40">
        {isPending ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : isError && messages.length === 0 ? (
          <LoadProblem what="team messages" onRetry={() => void refetch()} />
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="size-5" />}
            title={
              channel === 'MANAGERS'
                ? 'No messages yet'
                : channel === 'DIRECT'
                ? 'Write to a colleague'
                : 'No messages yet'
            }
            description={
              channel === 'MANAGERS'
                ? 'Ask the front desk for supplies, help with a bill or a room.'
                : 'Only your team sees this, never customers.'
            }
            className="py-10"
          />
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === myUserId;
            return (
              <div
                key={msg.id}
                className={cn(
                  'flex flex-col max-w-[88%] space-y-1',
                  isMine ? 'ml-auto items-end' : 'mr-auto items-start',
                )}
              >
                <div className="flex items-center gap-1.5 text-xs text-on-surface-variant px-1">
                  <span className="font-semibold text-on-surface">
                    {isMine ? 'You' : msg.senderName}
                  </span>
                  <span>· {ROLE_LABEL[msg.senderRole] || msg.senderRole}</span>
                  <span>
                    ·{' '}
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div
                  className={cn(
                    'rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs',
                    isMine
                      ? 'bg-primary text-primary-foreground rounded-br-xs'
                      : 'border border-border bg-card text-on-surface rounded-bl-xs',
                  )}
                >
                  {msg.visit && (
                    <button
                      type="button"
                      onClick={() => onSelectVisitId?.(msg.visit!.id)}
                      className={cn(
                        'mb-1.5 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold transition-opacity',
                        isMine
                          ? 'bg-white/20 text-white hover:bg-white/30'
                          : 'bg-info-soft text-primary hover:opacity-85',
                        onSelectVisitId ? 'cursor-pointer' : 'cursor-default',
                      )}
                    >
                      <Ticket className="size-3" />
                      <span>
                        {msg.visit.displayId || 'Ticket'}
                        {msg.visit.customerName ? ` · ${msg.visit.customerName}` : ''}
                      </span>
                    </button>
                  )}
                  <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="shrink-0 border-t border-border bg-card p-3 space-y-2"
      >
        {activeVisit && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAttachTicket((v) => !v)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                attachTicket
                  ? 'border-primary bg-info-soft text-primary'
                  : 'border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface',
              )}
            >
              <Ticket className="size-3" />
              <span>
                {attachTicket ? 'Linked:' : 'Tag'}{' '}
                {activeVisit.displayId || activeVisit.ticketNumber || 'Current ticket'}
              </span>
            </button>
            {channel === 'MANAGERS' && (
              <Badge tone="neutral" size="sm">
                Goes to the front desk
              </Badge>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Team chat message"
            maxLength={1500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              channel === 'MANAGERS'
                ? 'Message the front desk'
                : channel === 'DIRECT'
                ? 'Message your colleague'
                : 'Message the whole team'
            }
            disabled={sending || (channel === 'DIRECT' && !activePeerId)}
            className={cn(fieldBase, 'h-9 flex-1 text-xs')}
          />
          <Button
            type="submit"
            size="sm"
            loading={sending}
            disabled={!draft.trim() || sending || (channel === 'DIRECT' && !activePeerId)}
            aria-label="Send internal message"
          >
            <Send className="size-3.5" />
          </Button>
        </div>
      </form>
    </div>
  );
};

