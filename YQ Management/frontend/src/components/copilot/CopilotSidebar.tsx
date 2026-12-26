import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  X,
  Send,
  History,
  SquarePen,
  Trash2,
  Check,
  Undo2,
  ChevronDown,
  Zap,
  Brain,
  SlidersHorizontal,
  TrendingUp,
  GitBranch,
  Clock,
  CreditCard,
  Users,
  AlertCircle,
  Loader2,
  ArrowRight,
  ChevronLeft,
  ExternalLink,
  Square,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi, streamSsePost } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { useUI } from '@/components/UIContext';
import { cn } from '@/lib/utils';
import { Button, Badge } from '@/components/ui';
import { CopilotMarkdownView } from '@/components/settings/operations/CopilotMarkdownView';
import {
  getCopilotRouteConfig,
  type CopilotStarterPrompt,
} from './copilot-routes';

type PreferredProvider = 'gemini' | 'groq' | 'openrouter';
type DraftStatus = 'pending' | 'applied' | 'rejected' | 'undone';

interface DiffChangeItem {
  field: string;
  label: string;
  before: string;
  after: string;
  uiHref?: string;
}

interface DraftSummaryCard {
  id: string;
  title: string;
  summary: string;
  changes: DiffChangeItem[];
  status: DraftStatus;
  canUndo: boolean;
  isBooking: boolean;
}

interface ChatMessageItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  modelUsed?: string;
  executionTime?: string;
  drafts?: DraftSummaryCard[];
  shouldAnimate?: boolean;
}

interface CopilotThreadItem {
  id: string;
  title?: string;
  scope?: string;
  updatedAt?: string;
  createdAt: string;
}

interface CopilotSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const PROVIDER_META: Record<
  PreferredProvider,
  { label: string; shortLabel: string; icon: React.ReactNode }
> = {
  gemini: {
    label: 'Auto (Gemini)',
    shortLabel: 'Gemini',
    icon: <Sparkles className="size-3.5 text-primary" strokeWidth={1.75} />,
  },
  groq: {
    label: 'Fast (Groq)',
    shortLabel: 'Groq',
    icon: <Zap className="size-3.5 text-emerald-500" strokeWidth={1.75} />,
  },
  openrouter: {
    label: 'Deep Reasoning',
    shortLabel: 'OpenRouter',
    icon: <Brain className="size-3.5 text-violet-500" strokeWidth={1.75} />,
  },
};

function PromptIcon({ icon }: { icon: CopilotStarterPrompt['icon'] }) {
  const cls = 'size-4 text-primary shrink-0';
  switch (icon) {
    case 'trending':
      return <TrendingUp className={cls} strokeWidth={1.75} />;
    case 'workflow':
      return <GitBranch className={cls} strokeWidth={1.75} />;
    case 'clock':
      return <Clock className={cls} strokeWidth={1.75} />;
    case 'credit-card':
      return <CreditCard className={cls} strokeWidth={1.75} />;
    case 'users':
      return <Users className={cls} strokeWidth={1.75} />;
    case 'sliders':
      return <SlidersHorizontal className={cls} strokeWidth={1.75} />;
    default:
      return <Sparkles className={cls} strokeWidth={1.75} />;
  }
}

function normalizeDraftStatus(raw: unknown, fallback: DraftStatus): DraftStatus {
  const s = String(raw || '').toUpperCase();
  if (s === 'APPLIED') return 'applied';
  if (s === 'REJECTED') return 'rejected';
  if (s === 'UNDONE') return 'undone';
  if (s === 'PENDING') return 'pending';
  return fallback;
}

function formatDiffVal(val: unknown, fallback: string): string {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'boolean') return val ? 'On' : 'Off';
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val);
    } catch {
      return fallback;
    }
  }
  return String(val);
}

function mapRawDraft(raw: Record<string, unknown>, initialStatus: DraftStatus = 'pending'): DraftSummaryCard {
  const rawDiffs = Array.isArray(raw.diffSummary) ? raw.diffSummary : [];
  const changes: DiffChangeItem[] = rawDiffs.map((ds) => {
    const entry = ds as Record<string, unknown>;
    return {
      field: String(entry.field ?? 'setting'),
      label: String(entry.humanLabel ?? entry.field ?? 'Setting'),
      // A new booking has nothing before it to cross out.
      before: formatDiffVal(entry.before, raw.entityType === 'appointment' ? '' : 'None'),
      after: formatDiffVal(entry.after, 'Updated'),
      uiHref: typeof entry.uiHref === 'string' && entry.uiHref.startsWith('/dashboard/') ? entry.uiHref : undefined,
    };
  });

  const entityType = typeof raw.entityType === 'string' ? raw.entityType : '';
  const undoableTypes = new Set(['service', 'location', 'whatsapp_template', 'settings_batch']);
  const canUndo =
    typeof raw.canUndo === 'boolean'
      ? raw.canUndo
      : entityType
      ? undoableTypes.has(entityType)
      : false;

  const isBooking = entityType === 'appointment';
  const title = isBooking
    ? 'Booking'
    : entityType === 'settings_batch'
      ? 'Settings Batch Draft'
      : entityType === 'whatsapp_template'
      ? 'WhatsApp Template Draft'
      : entityType === 'service'
      ? 'Service Update Draft'
      : entityType === 'journey' || entityType === 'flow'
      ? 'Visit Flow Draft'
      : entityType === 'location'
      ? 'Branch Configuration Draft'
      : 'Staged Workspace Draft';

  return {
    id: String(raw.draftId ?? raw.id ?? ''),
    title,
    summary: String(raw.changeSummary ?? raw.message ?? 'Review proposed changes before applying.'),
    changes,
    status: normalizeDraftStatus(raw.status, initialStatus),
    canUndo,
    isBooking,
  };
}

/** Session memory cache cleared whenever the authenticated user/tenant changes. */
const threadMessagesCache = new Map<string, ChatMessageItem[]>();
let cachedOwnerKey = '';

function mapApiMessages(rawMsgs: Record<string, unknown>[]): ChatMessageItem[] {
  return rawMsgs.map((m, idx) => {
    const contentObj =
      typeof m.content === 'string'
        ? { text: m.content }
        : ((m.content as Record<string, unknown>) || {});
    const rawDrafts = Array.isArray(contentObj.drafts) ? contentObj.drafts : [];
    const drafts = rawDrafts
      .map((d) => mapRawDraft(d as Record<string, unknown>, 'pending'))
      .filter((d) => Boolean(d.id));

    return {
      id: String(m.id ?? `msg-${idx}`),
      sender: m.role === 'user' ? 'user' : 'assistant',
      text: String(contentObj.text ?? ''),
      timestamp: m.createdAt
        ? new Date(String(m.createdAt)).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '',
      drafts: drafts.length > 0 ? drafts : undefined,
      shouldAnimate: false,
    };
  });
}

export function CopilotSidebar({ isOpen, onClose }: CopilotSidebarProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { getCopilotThreadId, setCopilotThreadId } = useUI();

  const ownerKey = `${user?.tenantId || ''}:${user?.userId || user?.id || ''}`;
  useEffect(() => {
    if (cachedOwnerKey !== ownerKey) {
      threadMessagesCache.clear();
      cachedOwnerKey = ownerKey;
    }
  }, [ownerKey]);

  const routeConfig = getCopilotRouteConfig(
    router.pathname || '/dashboard',
    router.query as Record<string, string | string[] | undefined>,
    user?.role,
  );
  const threadKey = routeConfig.activeEntity
    ? `${routeConfig.scope}:${routeConfig.activeEntity.type}:${routeConfig.activeEntity.id}`
    : routeConfig.scope;

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string>('Analyzing workspace context...');
  const [loadingActiveThread, setLoadingActiveThread] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [provider, setProvider] = useState<PreferredProvider>('gemini');
  const [showProviderMenu, setShowProviderMenu] = useState(false);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [threads, setThreads] = useState<CopilotThreadItem[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [busyDraftId, setBusyDraftId] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string>('');

  const msgSeqRef = useRef(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const providerMenuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevThreadKeyRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Close provider popover on outside click
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (providerMenuRef.current && !providerMenuRef.current.contains(e.target as Node)) {
        setShowProviderMenu(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Scroll cleanly to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  // Restore active conversation for the current page/scope when opening or switching scopes.
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const saved = getCopilotThreadId(threadKey);
    const scopeChanged = prevThreadKeyRef.current !== threadKey;
    prevThreadKeyRef.current = threadKey;

    const loadThreadMessages = async (targetId: string) => {
      const cached = threadMessagesCache.get(targetId);
      if (cached) {
        await Promise.resolve();
        if (cancelled) return;
        setThreadId(targetId);
        setMessages(cached);
        return;
      }
      setLoadingActiveThread(true);
      try {
        const rawMsgs = await fetchApi(`/copilot/threads/${targetId}/messages`);
        if (cancelled) return;
        const mapped = Array.isArray(rawMsgs)
          ? mapApiMessages(rawMsgs as Record<string, unknown>[])
          : [];
        threadMessagesCache.set(targetId, mapped);
        setThreadId(targetId);
        setMessages(mapped);
      } catch {
        if (!cancelled) {
          setThreadId(null);
          setMessages([]);
        }
      } finally {
        if (!cancelled) setLoadingActiveThread(false);
      }
    };

    const syncThread = async () => {
      await Promise.resolve();
      if (cancelled) return;

      if (scopeChanged) {
        setSendError(null);
        setIsHistoryOpen(false);
      }

      if (saved === '') {
        if (threadId !== null) setThreadId(null);
        if (messages.length > 0 && scopeChanged) setMessages([]);
        return;
      }

      if (saved && (scopeChanged || threadId !== saved || messages.length === 0)) {
        await loadThreadMessages(saved);
        return;
      }

      if (!saved && scopeChanged) {
        setThreadId(null);
        setMessages([]);
        try {
          const list = await fetchApi('/copilot/threads');
          if (cancelled || !Array.isArray(list)) return;
          const match = (list as CopilotThreadItem[]).find(
            (t) => t.scope === routeConfig.scope,
          );
          if (match?.id) {
            setCopilotThreadId(threadKey, match.id);
            await loadThreadMessages(match.id);
          }
        } catch {
          // Keep clean starter state if threads fail to load
        }
      }
    };

    void syncThread();
    return () => {
      cancelled = true;
    };
  }, [isOpen, threadKey, routeConfig.scope, getCopilotThreadId, setCopilotThreadId, threadId, messages.length]);

  // Focus composer when opening
  useEffect(() => {
    if (isOpen && !isHistoryOpen) {
      const id = window.setTimeout(() => textareaRef.current?.focus(), 80);
      return () => window.clearTimeout(id);
    }
  }, [isOpen, isHistoryOpen]);

  const fetchThreads = useCallback(async () => {
    setLoadingThreads(true);
    try {
      const data = await fetchApi('/copilot/threads');
      if (Array.isArray(data)) {
        setThreads(data as CopilotThreadItem[]);
      }
    } catch {
      toast.error('Unable to load Copilot history');
    } finally {
      setLoadingThreads(false);
    }
  }, []);

  const handleToggleHistory = () => {
    const next = !isHistoryOpen;
    setIsHistoryOpen(next);
    if (next) {
      fetchThreads();
    }
  };

  const handleNewChat = () => {
    setCopilotThreadId(threadKey, '');
    setThreadId(null);
    setMessages([]);
    setSendError(null);
    setIsHistoryOpen(false);
  };

  const handleSelectThread = async (thread: CopilotThreadItem) => {
    setThreadId(thread.id);
    setCopilotThreadId(threadKey, thread.id);
    setIsHistoryOpen(false);
    setSendError(null);
    const cached = threadMessagesCache.get(thread.id);
    if (cached) {
      setMessages(cached);
    }
    try {
      const rawMsgs = await fetchApi(`/copilot/threads/${thread.id}/messages`);
      if (Array.isArray(rawMsgs)) {
        const mapped = mapApiMessages(rawMsgs as Record<string, unknown>[]);
        threadMessagesCache.set(thread.id, mapped);
        setMessages(mapped);
      } else {
        setMessages([]);
      }
    } catch {
      toast.error('Failed to load thread messages');
    }
  };

  const handleDeleteThread = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await fetchApi(`/copilot/threads/${id}`, { method: 'DELETE' });
      threadMessagesCache.delete(id);
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (threadId === id) {
        handleNewChat();
      }
      toast.success('Conversation deleted');
    } catch {
      toast.error('Could not delete conversation');
    }
  };

  const invalidateWorkspaceQueries = useCallback(
    (extraKeys?: string[]) => {
      const baseKeys = [
        'services',
        'service',
        'service-catalog',
        'locations',
        'location',
        'service-flows',
        'service-flow',
        'queues',
        'tenant',
        'communication',
        'email-settings',
        'tax',
        'resources',
        'analytics',
        'visits',
        'appointments',
        'schedule-view',
        'waitlist',
        'my-desk',
      ];
      const merged = Array.from(new Set([...baseKeys, ...(extraKeys || [])]));
      return Promise.all(
        merged.map((k) => queryClient.invalidateQueries({ queryKey: [k] })),
      );
    },
    [queryClient],
  );

  const updateDraftStatus = (draftId: string, nextStatus: DraftStatus, canUndo?: boolean) => {
    setMessages((prev) => {
      const updated = prev.map((msg) => {
        if (!msg.drafts || !msg.drafts.some((d) => d.id === draftId)) return msg;
        return {
          ...msg,
          drafts: msg.drafts.map((d) =>
            d.id === draftId
              ? { ...d, status: nextStatus, canUndo: canUndo ?? d.canUndo }
              : d,
          ),
        };
      });
      if (threadId) threadMessagesCache.set(threadId, updated);
      return updated;
    });
  };

  const handleConfirmDraft = async ({ id: draftId, isBooking }: DraftSummaryCard) => {
    if (!draftId) return;
    setBusyDraftId(draftId);
    try {
      const res = (await fetchApi(`/copilot/drafts/${draftId}/confirm`, {
        method: 'POST',
      })) as { canUndo?: boolean; invalidateQueryKeys?: string[] } | null;
      updateDraftStatus(draftId, 'applied', res?.canUndo);
      await invalidateWorkspaceQueries(res?.invalidateQueryKeys);
      toast.success(isBooking ? 'Done. The schedule is up to date.' : 'Changes applied to workspace');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to apply draft';
      toast.error(msg);
    } finally {
      setBusyDraftId(null);
    }
  };

  const handleRejectDraft = async (draftId: string) => {
    if (!draftId) return;
    setBusyDraftId(draftId);
    try {
      await fetchApi(`/copilot/drafts/${draftId}/reject`, { method: 'POST' });
      updateDraftStatus(draftId, 'rejected');
      toast.success('Draft discarded');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to discard draft';
      toast.error(msg);
    } finally {
      setBusyDraftId(null);
    }
  };

  const handleUndoDraft = async (draftId: string) => {
    if (!draftId) return;
    setBusyDraftId(draftId);
    try {
      const res = (await fetchApi(`/copilot/drafts/${draftId}/undo`, {
        method: 'POST',
      })) as { invalidateQueryKeys?: string[] } | null;
      updateDraftStatus(draftId, 'undone');
      await invalidateWorkspaceQueries(res?.invalidateQueryKeys);
      toast.success('Draft rolled back');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to undo draft';
      toast.error(msg);
    } finally {
      setBusyDraftId(null);
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsSending(false);
  };

  const handleSend = useCallback(async (overrideText?: string) => {
    const promptText = (overrideText ?? input).trim();
    if (!promptText || isSending) return;
    setLastPrompt(promptText);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    msgSeqRef.current += 1;
    const userMsg: ChatMessageItem = {
      id: `u-${msgSeqRef.current}`,
      sender: 'user',
      text: promptText,
      timestamp: 'Just now',
    };

    msgSeqRef.current += 1;
    const assistantMsgId = `a-${msgSeqRef.current}`;

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) setInput('');
    setSendError(null);
    setStreamStatus('Analyzing workspace context...');
    setIsSending(true);

    const startedAt = performance.now();
    let streamedText = '';
    type CopilotDonePayload = {
      threadId?: string;
      reply?: string;
      drafts?: Record<string, unknown>[];
      modelUsed?: string;
    };
    let finalPayload: CopilotDonePayload | null = null;

    const upsertAssistantText = (nextText: string, extra?: Partial<ChatMessageItem>) => {
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === assistantMsgId);
        if (!exists) {
          return [
            ...prev,
            {
              id: assistantMsgId,
              sender: 'assistant',
              text: nextText,
              timestamp: 'Just now',
              shouldAnimate: false,
              ...extra,
            },
          ];
        }
        return prev.map((m) =>
          m.id === assistantMsgId ? { ...m, text: nextText, ...extra } : m,
        );
      });
    };

    try {
      await streamSsePost<{
        type?: string;
        text?: string;
        message?: string;
        threadId?: string;
        reply?: string;
        drafts?: Record<string, unknown>[];
        modelUsed?: string;
      }>(
        '/copilot/chat/stream',
        {
          threadId: threadId || undefined,
          scope: routeConfig.scope,
          routeContext: router.asPath || router.pathname,
          activeEntity: routeConfig.activeEntity,
          message: promptText,
          preferredProvider: provider,
        },
        (evt) => {
          if (evt.type === 'status' && evt.text) {
            setStreamStatus(evt.text);
          } else if (evt.type === 'delta' && evt.text) {
            streamedText += evt.text;
            upsertAssistantText(streamedText);
          } else if (evt.type === 'done') {
            finalPayload = evt;
          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'Copilot request failed');
          }
        },
        controller.signal,
      );

      const donePayload = finalPayload as CopilotDonePayload | null;
      const resolvedThreadId = donePayload?.threadId || threadId;
      if (resolvedThreadId) {
        setThreadId(resolvedThreadId);
        setCopilotThreadId(threadKey, resolvedThreadId);
      }

      const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(1);
      const draftCards =
        donePayload?.drafts && donePayload.drafts.length > 0
          ? donePayload.drafts
              .map((d) => mapRawDraft(d, 'pending'))
              .filter((d) => Boolean(d.id))
          : undefined;
      const finalReply =
        donePayload?.reply ||
        streamedText ||
        'Done. Let me know if you want to refine anything.';

      upsertAssistantText(finalReply, {
        modelUsed: donePayload?.modelUsed,
        executionTime: `${elapsedSec}s`,
        drafts: draftCards,
        shouldAnimate: false,
      });

      if (resolvedThreadId) {
        setMessages((latest) => {
          threadMessagesCache.set(resolvedThreadId, latest);
          return latest;
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Copilot request failed. Please try again.';
      setSendError(message);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsSending(false);
    }
  }, [
    input,
    isSending,
    provider,
    routeConfig.activeEntity,
    routeConfig.scope,
    router.asPath,
    router.pathname,
    setCopilotThreadId,
    threadId,
    threadKey,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!isOpen) return null;

  const panelBody = (
    <div className="flex h-full w-full flex-col bg-card text-on-surface">
      {/* Header matching global 56px bar */}
      <div className="flex h-header-h shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
            <Sparkles className="size-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold tracking-tight text-on-surface">
                Copilot
              </span>
              <Badge tone="info" size="sm" className="font-medium">
                {routeConfig.badge}
              </Badge>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleNewChat}
            title="New conversation"
            aria-label="New conversation"
          >
            <SquarePen className="size-4" strokeWidth={1.75} />
          </Button>
          <Button
            type="button"
            variant={isHistoryOpen ? 'secondary' : 'ghost'}
            size="icon-sm"
            onClick={handleToggleHistory}
            title="Conversation history"
            aria-label="Conversation history"
          >
            <History className="size-4" strokeWidth={1.75} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            title="Close Copilot"
            aria-label="Close Copilot"
          >
            <X className="size-4" strokeWidth={1.75} />
          </Button>
        </div>
      </div>

      {/* Thread History View OR Active Conversation */}
      {isHistoryOpen ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
            <button
              type="button"
              onClick={() => setIsHistoryOpen(false)}
              className="inline-flex items-center gap-1 text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <ChevronLeft className="size-3.5" />
              Back to chat
            </button>
            <span className="text-xs font-medium text-on-surface-variant">
              Recent threads
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-1.5">
            {loadingThreads ? (
              <div className="flex items-center justify-center py-10 text-xs text-on-surface-variant gap-2">
                <Loader2 className="size-4 animate-spin" />
                Loading history...
              </div>
            ) : threads.length === 0 ? (
              <div className="py-12 text-center text-xs text-on-surface-variant">
                No previous conversations yet.
              </div>
            ) : (
              threads.map((t) => {
                const isSelected = t.id === threadId;
                return (
                  <div
                    key={t.id}
                    onClick={() => handleSelectThread(t)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectThread(t);
                      }
                    }}
                    className={cn(
                      'group flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer',
                      isSelected
                        ? 'border-primary/40 bg-info-soft/70 text-on-surface'
                        : 'border-transparent hover:border-border hover:bg-surface-container-low',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-on-surface">
                        {t.title || 'Untitled conversation'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-on-surface-variant">
                        {new Date(t.updatedAt || t.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteThread(e, t.id)}
                      className="rounded p-1 text-on-surface-variant opacity-60 transition-opacity hover:bg-danger-soft hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                      aria-label="Delete thread"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
          {loadingActiveThread ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-on-surface-variant">
              <Loader2 className="size-4 animate-spin text-primary" />
              Restoring active conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-4 pt-2">
              <div className="space-y-1">
                <h2 className="text-base font-semibold tracking-tight text-on-surface">
                  {routeConfig.heading}
                </h2>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  {routeConfig.subtitle}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-outline">
                  Suggested prompts
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {routeConfig.starterPrompts.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSend(item.prompt)}
                      className="group flex items-start gap-3 rounded-xl border border-border bg-surface-container-low p-3 text-left transition-colors hover:border-primary/40 hover:bg-surface-container cursor-pointer"
                    >
                      <div className="mt-0.5 rounded-lg bg-card p-1.5 border border-border">
                        <PromptIcon icon={item.icon} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium text-on-surface group-hover:text-primary transition-colors">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-on-surface-variant line-clamp-2">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn('space-y-2', msg.sender === 'user' ? 'flex flex-col items-end' : '')}
              >
                {msg.sender === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-[13px] leading-relaxed text-primary-foreground shadow-xs [overflow-wrap:anywhere]">
                    {msg.text}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-border bg-surface-container-low px-3.5 py-3 [overflow-wrap:anywhere]">
                      <CopilotMarkdownView
                        content={msg.text}
                        typewriter={Boolean(msg.shouldAnimate)}
                      />
                    </div>

                    {msg.drafts && msg.drafts.map((draft) => (
                      <div key={draft.id} className="rounded-xl border border-border bg-surface-container-lowest p-3.5 space-y-3 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-on-surface">
                              {draft.title}
                            </p>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                              {draft.summary}
                            </p>
                          </div>
                          <Badge
                            tone={
                              draft.status === 'applied'
                                ? 'success'
                                : draft.status === 'rejected' || draft.status === 'undone'
                                ? 'neutral'
                                : 'warning'
                            }
                            size="sm"
                          >
                            {draft.status === 'applied'
                              ? draft.isBooking
                                ? 'Done'
                                : 'Applied'
                              : draft.status === 'rejected'
                              ? 'Discarded'
                              : draft.status === 'undone'
                              ? 'Rolled back'
                              : 'Pending review'}
                          </Badge>
                        </div>

                        {draft.changes.length > 0 && (
                          <div className="divide-y divide-border/70 rounded-lg border border-border bg-surface-container-low text-xs">
                            {draft.changes.map((c, idx) => (
                              <div key={`${c.field}-${idx}`} className="px-2.5 py-2 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-on-surface">{c.label}</span>
                                  {c.uiHref && (
                                    <Link
                                      href={c.uiHref}
                                      className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-primary hover:underline"
                                      title="Open in Settings"
                                    >
                                      Open
                                      <ExternalLink className="size-2.5" aria-hidden />
                                    </Link>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                                  {c.before && (
                                    <>
                                      <span className="text-on-surface-variant line-through">{c.before}</span>
                                      <ArrowRight className="size-3 text-outline shrink-0" />
                                    </>
                                  )}
                                  <span className="font-medium text-success">{c.after}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-0.5">
                          {draft.status === 'pending' && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                disabled={busyDraftId === draft.id}
                                onClick={() => handleRejectDraft(draft.id)}
                              >
                                Discard
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                loading={busyDraftId === draft.id}
                                onClick={() => handleConfirmDraft(draft)}
                              >
                                <Check className="size-3.5" />
                                {draft.isBooking ? 'Confirm' : 'Confirm & Apply'}
                              </Button>
                            </>
                          )}

                          {draft.status === 'applied' && draft.canUndo && (
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              loading={busyDraftId === draft.id}
                              onClick={() => handleUndoDraft(draft.id)}
                            >
                              <Undo2 className="size-3.5" />
                              Undo change
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}

                    {(msg.executionTime || msg.modelUsed) && (
                      <div className="flex items-center gap-2 px-1 text-[11px] text-outline">
                        {msg.modelUsed && <span>{msg.modelUsed}</span>}
                        {msg.modelUsed && msg.executionTime && <span>·</span>}
                        {msg.executionTime && <span className="tabular-nums">{msg.executionTime}</span>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {isSending && (
            <div className="flex items-center justify-between gap-2.5 rounded-xl border border-border bg-surface-container-low px-3.5 py-2.5 text-xs text-on-surface-variant">
              <div className="flex min-w-0 items-center gap-2">
                <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
                <span className="truncate">{streamStatus}</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleStopStream}
                aria-label="Stop generating"
                className="shrink-0"
              >
                <Square className="size-3" />
                Stop
              </Button>
            </div>
          )}

          {sendError && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2.5 text-xs text-danger">
              <div className="flex min-w-0 items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span className="flex-1">{sendError}</span>
              </div>
              {lastPrompt && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => handleSend(lastPrompt)}
                  className="shrink-0 text-danger hover:bg-danger/10"
                >
                  <RotateCcw className="size-3" />
                  Retry
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Composer */}
      {!isHistoryOpen && (
        <div className="shrink-0 border-t border-border bg-card p-3 space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <div className="relative" ref={providerMenuRef}>
              <button
                type="button"
                aria-expanded={showProviderMenu}
                aria-haspopup="menu"
                onClick={() => setShowProviderMenu((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-container-low px-2 py-1 text-[11px] font-medium text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
                {PROVIDER_META[provider].icon}
                <span>{PROVIDER_META[provider].label}</span>
                <ChevronDown className="size-3 text-outline" />
              </button>

              {showProviderMenu && (
                <div className="absolute bottom-full left-0 mb-1.5 w-48 rounded-xl border border-border bg-popover p-1 shadow-lg z-20">
                  {(Object.keys(PROVIDER_META) as PreferredProvider[]).map((key) => {
                    const meta = PROVIDER_META[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setProvider(key);
                          setShowProviderMenu(false);
                        }}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer',
                          provider === key
                            ? 'bg-surface-container text-on-surface font-medium'
                            : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
                        )}
                      >
                        {meta.icon}
                        <span className="flex-1">{meta.label}</span>
                        {provider === key && <Check className="size-3.5 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <span className="text-[11px] text-outline">Enter to send</span>
          </div>

          <div className="flex items-end gap-2 rounded-xl border border-input bg-surface-container-lowest p-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20 transition-all">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Ask Copilot about ${routeConfig.badge.toLowerCase()}...`}
              disabled={isSending}
              className="flex-1 resize-none bg-transparent text-[13px] leading-relaxed text-on-surface placeholder:text-outline focus:outline-none max-h-28"
            />
            <Button
              type="button"
              size="icon-sm"
              disabled={!input.trim() || isSending}
              onClick={() => handleSend()}
              aria-label="Send message"
            >
              <Send className="size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-[119] bg-black/50 backdrop-blur-xs lg:hidden"
      />
      <aside
        aria-label="Qmova Copilot"
        className="fixed inset-y-0 right-0 z-[120] flex h-full w-full max-w-[390px] shrink-0 overflow-hidden border-l border-border bg-card shadow-2xl lg:static lg:z-auto lg:w-[360px] lg:max-w-none lg:shadow-none xl:w-[390px]"
      >
        {panelBody}
      </aside>
    </>
  );
}
