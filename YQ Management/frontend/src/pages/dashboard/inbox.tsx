import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { LoadProblem } from '@/components/offline/LoadProblem';
import Head from 'next/head';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/AdminLayout';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import {
  MessageSquare,
  Send,
  Search,
  Phone,
  RefreshCw,
  Trash2,
  Smile,
  Paperclip,
  X,
  Image as ImageIcon,
  FileText,
  ArrowLeft,
  Plus,
  Bot,
  MapPin,
  CheckCheck,
  User,
  UserCheck,
  PanelRightClose,
  PanelRightOpen,
  PhoneCall,
  Key,
  Ticket,
  Bell,
  AlertTriangle,
  Radio,
  Star,
  Sparkles,
  ShieldCheck,
  Check,
  ChevronDown,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Textarea,
} from '@/components/ui';
import EmojiPicker, { EmojiClickData, Theme } from 'emoji-picker-react';
import { toast } from 'sonner';
import { useSocket } from '../../components/SocketProvider';
import { useAuth } from '../../components/AuthContext';
import { useLocation } from '../../components/LocationContext';
import { usePlan } from '../../hooks/usePlan';
import { ConfirmModal } from '../../components/modals/ConfirmModal';
import { VisitSheet } from '../../components/visit-sheet';
import { FeatureGuard } from '../../components/guards/FeatureGuard';
import { useNow } from '../../components/visit-sheet/useNow';

// ── Canned Quick Responses ───────────────────────────────────────────────────
const QUICK_RESPONSES = [
  { label: '👋 Greeting', text: 'Hello! How can we assist you today?' },
  { label: '🎫 Ticket Called', text: 'Your ticket has been called! Please approach the service desk.' },
  { label: '⏳ Short Delay', text: 'Thank you for your patience. We are running slightly behind and will call your number shortly.' },
  { label: '📍 Directions', text: 'We are located at the main reception entrance. Please let us know if you need directions.' },
  { label: '✅ Thank You', text: 'Thank you for visiting us! Have a wonderful rest of your day.' },
];

// ── Time & Date Helpers ─────────────────────────────────────────────────────
function formatRelativeTime(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);

  if (isNaN(d.getTime())) return '';
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function getDateSeparator(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today.getTime() - msgDate.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function getAutomatedBadge(type?: string, body?: string): { label: string; icon: React.ElementType } | null {
  if (body?.includes('check-in code') || type === 'otp') {
    return { label: 'Check-in OTP', icon: Key };
  }
  if (body?.includes('appointment is scheduled') || body?.includes('checked in') || type === 'queue_joined') {
    return { label: 'Ticket Confirmation', icon: Ticket };
  }
  if (body?.includes("You're late") || body?.includes('Reminder') || type === 'reminder') {
    return { label: 'Reminder Notice', icon: Bell };
  }
  if (body?.includes('SLA BREACH') || type === 'sla_breach') {
    return { label: 'SLA Escalation', icon: AlertTriangle };
  }
  if (type === 'now_serving') {
    return { label: 'Now Serving Call', icon: Radio };
  }
  if (type === 'position_update') {
    return { label: 'Queue Position', icon: RefreshCw };
  }
  if (type === 'survey' || body?.includes('experience? Reply')) {
    return { label: 'CSAT Survey', icon: Star };
  }
  return null;
}

function renderMessageBody(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);

  return parts.map((part, index) => {
    if (part.match(urlRegex)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sky-300 dark:text-sky-400 underline underline-offset-2 break-all hover:opacity-80 font-medium"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      );
    }

    const boldRegex = /\*([^*]+)\*/g;
    const subParts = part.split(boldRegex);
    if (subParts.length > 1) {
      return (
        <span key={index}>
          {subParts.map((sub, sIdx) =>
            sIdx % 2 === 1 ? <strong key={sIdx} className="font-bold">{sub}</strong> : sub
          )}
        </span>
      );
    }

    return <span key={index}>{part}</span>;
  });
}

function getAvatarColor(nameOrPhone: string): string {
  const colors = [
    'bg-emerald-600',
    'bg-teal-600',
    'bg-cyan-600',
    'bg-blue-600',
    'bg-indigo-600',
    'bg-violet-600',
    'bg-amber-600',
  ];
  let sum = 0;
  for (let i = 0; i < nameOrPhone.length; i++) {
    sum += nameOrPhone.charCodeAt(i);
  }
  return colors[sum % colors.length];
}

function getInitials(nameOrPhone: string): string {
  const clean = nameOrPhone.trim();
  if (!clean) return '?';
  const parts = clean.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export default function InboxPage() {
  const router = useRouter();
  const { user } = useAuth();
  const plan = usePlan();
  const isSuperAdmin =
    user?.role === 'SUPER_ADMIN' ||
    (process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL &&
      user?.email?.toLowerCase() === process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL.toLowerCase());
  const canUseInbox =
    Boolean(user) && (Boolean(isSuperAdmin) || plan.isFeatureEnabled('whatsappChat'));
  const { allowedLocations: locations, activeLocationId: _activeLocationId } = useLocation();
  const queryClient = useQueryClient();
  const { socket } = useSocket();

  // ── Conversation & Chat State ──────────────────────────────────────────────
  const [selectedPhone, setSelectedPhone] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('phone')?.trim() || null;
    }
    return null;
  });

  // Auto-select conversation or initiate chat when navigated from service-desk with ?phone=...
  useEffect(() => {
    const qPhone = typeof router.query.phone === 'string' ? router.query.phone.trim() : null;
    if (qPhone) {
      const timer = setTimeout(() => {
        setSelectedPhone(qPhone);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [router.query.phone]);
  const [input, setInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [media, setMedia] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<string | null>(null);
  const [mediaName, setMediaName] = useState<string | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [previewImageModal, setPreviewImageModal] = useState<string | null>(null);

  // ── Filter & Search Toolbar State (WhatsApp Web Style) ───────────────────────
  const [tabFilter, setTabFilter] = useState<'all' | 'unread' | 'human' | 'automated'>('all');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('all');
  const [search, setSearch] = useState('');

  // ── UI Modals & Drawers ────────────────────────────────────────────────────
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [selectedCustomerIdForDrawer, setSelectedCustomerIdForDrawer] = useState<string | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [dismissed24hWarnings, setDismissed24hWarnings] = useState<Record<string, boolean>>({});

  // ── Refs ───────────────────────────────────────────────────────────────────
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const locationDropdownRef = useRef<HTMLDivElement>(null);

  // ── Location Dropdown State & Click-Outside Handler ────────────────────────
  const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (locationDropdownRef.current && !locationDropdownRef.current.contains(event.target as Node)) {
        setIsLocationDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsLocationDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Sync location selection with query params: only filter if tenant has multiple locations and user selected a specific one
  const isMultiLocation = (locations || []).length > 1;
  const effectiveLocationId = isMultiLocation && selectedLocationId !== 'all' ? selectedLocationId : undefined;
  const locParam = effectiveLocationId ? `?locationId=${effectiveLocationId}` : '';

  // ── Query Conversations ────────────────────────────────────────────────────
  const {
    data: conversations = [],
    isLoading: isLoadingConvos,
    isFetching: isFetchingConvos,
    unavailable: convosUnavailable,
    refetch: refetchConversations,
  } = useBoardQuery({
    what: 'the inbox',
    queryKey: ['inbox-conversations', effectiveLocationId],
    queryFn: () => fetchApi<AnyFixMe[]>(`/messages/inbox${locParam}`),
    enabled: canUseInbox,
    refetchInterval: canUseInbox ? 12000 : undefined, // supplemented by socket events
  });

  // ── Query Messages for Selected Phone ──────────────────────────────────────
  const {
    data: messages = [],
    isLoading: isLoadingMessages,
    unavailable: messagesUnavailable,
    refetch: refetchMessages,
  } = useBoardQuery({
    what: 'this conversation',
    queryKey: ['inbox-messages', selectedPhone],
    queryFn: () => fetchApi<AnyFixMe[]>(`/messages/inbox/${selectedPhone}`),
    enabled: canUseInbox && !!selectedPhone,
    refetchInterval: canUseInbox && !!selectedPhone ? 6000 : undefined, // supplemented by socket events
  });

  // Ensure non-null arrays for conversations and messages
  const safeConversations: AnyFixMe[] = useMemo(() => (Array.isArray(conversations) ? conversations : []), [conversations]);
  const nowMs = useNow(60_000);
  const safeMessages: AnyFixMe[] = useMemo(() => (Array.isArray(messages) ? messages : []), [messages]);

  // Selected conversation meta
  const currentConversation = useMemo(() => {
    return safeConversations.find((c: AnyFixMe) => c.customerPhone === selectedPhone);
  }, [safeConversations, selectedPhone]);

  // Query Current Tenant for custom canned responses
  const { data: currentTenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi<AnyFixMe>('/tenant/me'),
    enabled: canUseInbox,
    staleTime: 60000,
  });

  const quickResponses = useMemo(() => {
    const custom = currentTenant?.chatbotConfig?.cannedResponses;
    if (Array.isArray(custom) && custom.length > 0) {
      return custom;
    }
    return QUICK_RESPONSES;
  }, [currentTenant]);

  // Derive bot active state from conversation (isHumanPaused is false/undefined by default)
  const isHumanPaused = currentConversation?.isHumanPaused ?? false;
  const isBotActive = !isHumanPaused;

  // Auto-scroll on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [safeMessages]);

  // ── FE-01: Socket – Real-time message & conversation updates ────────────────
  useEffect(() => {
    if (!socket) return;

    // Message deleted
    const deletedHandler = (payload: AnyFixMe) => {
      if (payload.type === 'MESSAGE_DELETED') {
        queryClient.invalidateQueries({ queryKey: ['inbox-messages', selectedPhone] });
        queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
      }
    };

    // New incoming WhatsApp message – refresh message list + conversations
    const newMsgHandler = (payload: AnyFixMe) => {
      const phone = payload?.customerPhone || payload?.phone;
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
      if (phone === selectedPhone) {
        queryClient.invalidateQueries({ queryKey: ['inbox-messages', selectedPhone] });
      }
    };

    // Any conversation meta update (bot toggle, read, etc.)
    const convoUpdatedHandler = () => {
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
    };

    // Human handover alert
    const handoverAlertHandler = (payload: AnyFixMe) => {
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
      if (payload?.phone === selectedPhone) {
        queryClient.invalidateQueries({ queryKey: ['inbox-messages', selectedPhone] });
      }
      toast.warning(
        `🔔 Human Handover: Customer ${payload?.phone} requested human support. Assigned to: ${payload?.assignedAgentName || 'Support Team'}${payload?.assignedAgentRole ? ` (${payload.assignedAgentRole})` : ''}`,
        { duration: 7000 }
      );
    };

    socket.on('MESSAGE_DELETED', deletedHandler);
    socket.on('WHATSAPP_NEW_MESSAGE', newMsgHandler);
    socket.on('WHATSAPP_INCOMING', newMsgHandler);
    socket.on('NEW_INBOX_MESSAGE', newMsgHandler);
    socket.on('WHATSAPP_CONVERSATION_UPDATED', convoUpdatedHandler);
    socket.on('HUMAN_HANDOVER_ALERT', handoverAlertHandler);
    return () => {
      socket.off('MESSAGE_DELETED', deletedHandler);
      socket.off('WHATSAPP_NEW_MESSAGE', newMsgHandler);
      socket.off('WHATSAPP_INCOMING', newMsgHandler);
      socket.off('NEW_INBOX_MESSAGE', newMsgHandler);
      socket.off('WHATSAPP_CONVERSATION_UPDATED', convoUpdatedHandler);
      socket.off('HUMAN_HANDOVER_ALERT', handoverAlertHandler);
    };
  }, [socket, selectedPhone, queryClient]);

  // ── FE-02: Mark-as-read when a conversation is opened ──────────────────────
  useEffect(() => {
    if (!selectedPhone) return;
    // Optimistically zero the unread counter in local cache
    queryClient.setQueryData<AnyFixMe[]>(['inbox-conversations', effectiveLocationId], (old) => {
      if (!Array.isArray(old)) return old;
      return old.map((c: AnyFixMe) =>
        c.customerPhone === selectedPhone ? { ...c, unreadCount: 0 } : c
      );
    });
    // Fire-and-forget to backend
    fetchApi(`/messages/inbox/${selectedPhone}/mark-read`, { method: 'POST' }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPhone]);

  // Click outside emoji picker
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target as Node)) {
        setShowEmojiPicker(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Total Unread, Needs Human, and Automated counters for filter badges
  const totalUnreadCount = useMemo(() => {
    return safeConversations.reduce((acc: number, c: AnyFixMe) => acc + (c.unreadCount || 0), 0);
  }, [safeConversations]);

  const humanNeededCount = useMemo(() => {
    return safeConversations.filter((c: AnyFixMe) => c.isHumanPaused).length;
  }, [safeConversations]);

  const automatedCount = useMemo(() => {
    return safeConversations.filter((c: AnyFixMe) => c.lastMessage?.sender === 'SYSTEM' || c.lastMessage?.isAutomated).length;
  }, [safeConversations]);

  // ── Filtered Conversations (WhatsApp Web Style) ─────────────────────────────
  const filteredConversations = useMemo(() => {
    let list = [...safeConversations];

    // Filter by Tab (All, Unread, Human, Automated)
    if (tabFilter === 'unread') {
      list = list.filter((c: AnyFixMe) => (c.unreadCount || 0) > 0);
    } else if (tabFilter === 'human') {
      list = list.filter((c: AnyFixMe) => c.isHumanPaused);
    } else if (tabFilter === 'automated') {
      list = list.filter((c: AnyFixMe) => c.lastMessage?.sender === 'SYSTEM' || c.lastMessage?.isAutomated);
    }

    // Filter by Search Query
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter((c: AnyFixMe) => {
        const phone = (c.customerPhone || '').toLowerCase();
        const name = (c.customerName || '').toLowerCase();
        const msg = (c.lastMessage?.body || '').toLowerCase();
        return phone.includes(q) || name.includes(q) || msg.includes(q);
      });
    }

    // Always sort by latest message activity (just like WhatsApp Web)
    list.sort((a: AnyFixMe, b: AnyFixMe) => {
      if (tabFilter === 'unread') {
        const diff = (b.unreadCount || 0) - (a.unreadCount || 0);
        if (diff !== 0) return diff;
      }
      return new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime();
    });

    return list;
  }, [safeConversations, tabFilter, search]);

  // ── 24h Window Warning ──────────────────────────────────────────────────────
  const lastCustomerMsgAgeHours = useMemo(() => {
    const customerMsgs = safeMessages.filter((m: AnyFixMe) => m.sender === 'CUSTOMER');
    if (customerMsgs.length === 0) return null;
    const lastMsg = customerMsgs[customerMsgs.length - 1];
    const msgTime = new Date(lastMsg.createdAt).getTime();
    return (nowMs - msgTime) / (1000 * 60 * 60); // hours
  }, [safeMessages, nowMs]);

  const is24hExpired = lastCustomerMsgAgeHours !== null && lastCustomerMsgAgeHours >= 24;

  // ── FE-03: Bot / Human Toggle Mutation ─────────────────────────────────────
  const toggleBotMutation = useMutation({
    mutationFn: () =>
      fetchApi<AnyFixMe>(`/messages/inbox/${selectedPhone}/toggle-bot`, {
        method: 'POST',
        body: JSON.stringify({ paused: !isHumanPaused }),
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
      toast.success(data?.isHumanPaused ? '👤 Switched to human mode' : '🤖 Bot re-enabled');
    },
    onError: () => toast.error('Failed to toggle bot mode'),
  });

  // ── Sync Chat History from WhatsApp Evolution API ──────────────────────────
  const syncChatMutation = useMutation({
    mutationFn: () =>
      fetchApi<{ success: boolean; count: number }>(`/messages/inbox/${selectedPhone}/sync`, {
        method: 'POST',
      }),
    onSuccess: (data) => {
      if (data?.count && data.count > 0) {
        toast.success(`Synchronized ${data.count} WhatsApp message${data.count === 1 ? '' : 's'}`);
      } else {
        toast.info('WhatsApp chat history is up to date');
      }
      refetchMessages();
      refetchConversations();
    },
    onError: () => toast.error('Failed to sync WhatsApp history'),
  });

  // ── Send Message Mutation ──────────────────────────────────────────────────
  const sendMutation = useMutation({
    mutationFn: (payload: {
      text?: string;
      media?: string;
      mediaType?: string;
      fileName?: string;
    }) =>
      fetchApi(`/messages/inbox/${selectedPhone}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setInput('');
      removeMedia();
      queryClient.invalidateQueries({ queryKey: ['inbox-messages', selectedPhone] });
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
    },
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to send message'),
  });

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() && !media) return;
    if (sendMutation.isPending || !selectedPhone) return;
    sendMutation.mutate({
      text: input.trim() || undefined,
      media: media || undefined,
      mediaType: mediaType || undefined,
      fileName: mediaName || undefined,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File exceeds 5MB limit');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      setMedia(base64);
      setMediaType(file.type);
      setMediaName(file.name);
      if (file.type.startsWith('image/')) {
        setMediaPreview(base64);
      } else {
        setMediaPreview(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const removeMedia = () => {
    setMedia(null);
    setMediaType(null);
    setMediaName(null);
    setMediaPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const confirmDelete = async () => {
    if (!messageToDelete) return;
    setIsDeleting(true);
    try {
      await fetchApi(`/messages/inbox/${messageToDelete}`, { method: 'DELETE' });
      toast.success('Message deleted for everyone');
      setMessageToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['inbox-messages', selectedPhone] });
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
    } catch (e: AnyFixMe) {
      toast.error(e?.message || 'Failed to delete message');
    } finally {
      setIsDeleting(false);
    }
  };

  const onEmojiClick = (emojiData: EmojiClickData) => {
    setInput((prev) => prev + emojiData.emoji);
  };

  const handleRefresh = () => {
    refetchConversations();
    if (selectedPhone) refetchMessages();
    toast.success('Inbox refreshed');
  };

  return (
    <AdminLayout pageTitle="Inbox" noPadding={true}>
      <Head>
        <title>Inbox | Qmova</title>
      </Head>

      <FeatureGuard
        featureKey="whatsappChat"
        featureName="WhatsApp Live Chat"
        description="Two-way WhatsApp inbox and real-time customer messaging are available on Growth, Plus, and Enterprise plans."
      >
      <div className="w-full flex-1 min-h-0 h-full flex overflow-hidden bg-canvas">
        <h1 className="sr-only">Inbox</h1>
        {/* ── Column 1: Conversations List Sidebar ───────────────────────────── */}
        <div
          className={`flex h-full min-h-0 w-full shrink-0 flex-col border-r border-border bg-card transition-transform duration-300 md:w-80 lg:w-96 ${
            selectedPhone ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* 1. Sidebar Header: Title, Location Dropdown, Actions */}
          <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="text-sm font-semibold text-on-surface">Conversations</h2>
              <Badge tone="neutral" size="sm" className="tabular-nums">
                {safeConversations.length}
              </Badge>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Location Filter Dropdown */}
              <div className="relative" ref={locationDropdownRef}>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setIsLocationDropdownOpen((prev) => !prev)}
                  className="max-w-[140px] sm:max-w-[160px]"
                  title="Filter chats by location"
                >
                  <MapPin className="size-3 shrink-0 text-primary" />
                  <span className="truncate">
                    {selectedLocationId === 'all'
                      ? 'All Locations'
                      : (locations || []).find((l: AnyFixMe) => l.id === selectedLocationId)?.name || 'Location'}
                  </span>
                  <ChevronDown
                    className={`size-3 shrink-0 text-on-surface-variant transition-transform duration-200 ${
                      isLocationDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </Button>

                {isLocationDropdownOpen && (
                  <div className="absolute left-0 top-full z-50 mt-1.5 max-h-60 w-48 overflow-y-auto rounded-xl border border-border bg-card py-1 shadow-lg sm:w-52">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLocationId('all');
                        setIsLocationDropdownOpen(false);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
                        selectedLocationId === 'all'
                          ? 'bg-primary/10 font-semibold text-primary'
                          : 'text-on-surface hover:bg-muted/60'
                      }`}
                    >
                      <span className="truncate">All Locations</span>
                      {selectedLocationId === 'all' && (
                        <Check className="size-3.5 shrink-0 text-primary" />
                      )}
                    </button>

                    {(locations || []).map((loc: AnyFixMe) => {
                      const isSelected = selectedLocationId === loc.id;
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => {
                            setSelectedLocationId(loc.id);
                            setIsLocationDropdownOpen(false);
                          }}
                          title={loc.name}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-primary/10 font-semibold text-primary'
                              : 'text-on-surface hover:bg-muted/60'
                          }`}
                        >
                          <span className="truncate">{loc.name}</span>
                          {isSelected && (
                            <Check className="size-3.5 shrink-0 text-primary" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={handleRefresh}
                title="Refresh conversations"
                aria-label="Refresh conversations"
              >
                <RefreshCw className={`size-3.5 ${(isFetchingConvos && !isLoadingConvos) ? 'animate-spin text-primary' : ''}`} />
              </Button>

              <Button
                type="button"
                size="icon-xs"
                onClick={() => setIsNewChatModalOpen(true)}
                title="Start new conversation"
                aria-label="Start new conversation"
              >
                <Plus className="size-3.5" />
              </Button>
            </div>
          </div>

          {/* 2. Search Bar Row */}
          <div className="shrink-0 border-b border-border bg-card p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant" />
              <Input
                type="text"
                placeholder="Search name, phone or message..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-8 text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-on-surface-variant hover:text-on-surface"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 3. Filter Chips Row */}
          <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-muted/40 px-3 py-2">
            <button
              type="button"
              onClick={() => setTabFilter('all')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                tabFilter === 'all'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-on-surface-variant hover:bg-muted hover:text-on-surface'
              }`}
            >
              All
            </button>

            <button
              type="button"
              onClick={() => setTabFilter('unread')}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                tabFilter === 'unread'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-on-surface-variant hover:bg-muted hover:text-on-surface'
              }`}
            >
              <span>Unread</span>
              {totalUnreadCount > 0 && (
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] font-semibold tabular-nums ${
                    tabFilter === 'unread' ? 'bg-white/20 text-white' : 'bg-primary text-white'
                  }`}
                >
                  {totalUnreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTabFilter('human')}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                tabFilter === 'human'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-on-surface-variant hover:bg-muted hover:text-on-surface'
              }`}
            >
              <UserCheck className="size-3 text-amber-500" />
              <span>Needs Human</span>
              {humanNeededCount > 0 && (
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] font-semibold tabular-nums ${
                    tabFilter === 'human' ? 'bg-white/20 text-white' : 'bg-amber-500 text-white'
                  }`}
                >
                  {humanNeededCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTabFilter('automated')}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                tabFilter === 'automated'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-on-surface-variant hover:bg-muted hover:text-on-surface'
              }`}
            >
              <Bot className="size-3" />
              <span>Automated</span>
              {automatedCount > 0 && (
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] tabular-nums ${
                    tabFilter === 'automated'
                      ? 'bg-white/20 text-white'
                      : 'bg-muted text-on-surface-variant'
                  }`}
                >
                  {automatedCount}
                </span>
              )}
            </button>
          </div>

          {/* 4. Conversation Feed */}
          <div className="flex-1 divide-y divide-border/70 overflow-y-auto">
            {isLoadingConvos ? (
              <div className="space-y-2.5 p-3.5">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-lg" />
                ))}
              </div>
            ) : convosUnavailable ? (
              <LoadProblem what="conversations" onRetry={() => void refetchConversations()} />
            ) : filteredConversations.length === 0 ? (
              <EmptyState
                className="border-0 py-12"
                icon={<MessageSquare className="size-5" />}
                title="No conversations found"
                description={
                  search || tabFilter !== 'all' || selectedLocationId !== 'all'
                    ? 'Try clearing search or filters to see more results.'
                    : 'Incoming customer WhatsApp messages will appear here.'
                }
              />
            ) : (
              filteredConversations.map((c: AnyFixMe) => {
                const isSelected = selectedPhone === c.customerPhone;
                const isUnread = (c.unreadCount || 0) > 0;
                const lastMsg = c.lastMessage;
                const isCustomerSender = lastMsg?.sender === 'CUSTOMER';
                const isBotSender =
                  lastMsg?.sender === 'SYSTEM' || lastMsg?.isAutomated;
                const dossierCache = queryClient.getQueryData<AnyFixMe>([
                  'inbox-dossier',
                  c.customerPhone,
                ]);
                const itemDisplayName =
                  dossierCache?.customer?.name ||
                  c.customerName ||
                  c.customerPhone;

                return (
                  <button
                    key={c.id || c.customerPhone}
                    type="button"
                    onClick={() => setSelectedPhone(c.customerPhone)}
                    className={`flex w-full cursor-pointer items-start gap-3 p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-l-2 border-l-primary bg-primary/10'
                        : 'border-l-2 border-l-transparent hover:bg-muted/40'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white shadow-xs ${getAvatarColor(
                          itemDisplayName,
                        )}`}
                      >
                        {getInitials(itemDisplayName)}
                      </div>
                      {isUnread && (
                        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-card bg-primary" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="mb-0.5 flex items-center justify-between gap-1">
                        <span
                          className={`truncate text-xs font-semibold ${
                            isSelected ? 'text-primary' : 'text-on-surface'
                          }`}
                        >
                          {itemDisplayName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-on-surface-variant">
                          {formatRelativeTime(c.lastMessageAt || c.updatedAt)}
                        </span>
                      </div>

                      {itemDisplayName !== c.customerPhone && (
                        <p className="mb-1 truncate font-mono text-[11px] tabular-nums text-on-surface-variant">
                          {c.customerPhone}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-xs ${
                            isUnread ? 'font-semibold text-on-surface' : 'text-on-surface-variant'
                          }`}
                        >
                          {lastMsg ? (
                            <>
                              <span className="mr-1 opacity-70">
                                {isCustomerSender ? '' : isBotSender ? 'Bot: ' : 'You: '}
                              </span>
                              {lastMsg.body}
                            </>
                          ) : (
                            <span className="italic opacity-60">No messages yet</span>
                          )}
                        </p>

                        {isUnread && (
                          <Badge tone="info" variant="solid" size="sm" className="shrink-0 tabular-nums">
                            {c.unreadCount}
                          </Badge>
                        )}
                      </div>

                      {c.isHumanPaused && (
                        <div className="mt-1 flex items-center gap-1.5">
                          <Badge tone="warning" size="sm">
                            <UserCheck className="size-2.5 shrink-0" />
                            <span className="max-w-[150px] truncate">
                              {c.assignedAgentName || 'Human Assigned'}
                            </span>
                          </Badge>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* ── Column 2: Chat Conversation Window ─────────────────────────────── */}
        <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-canvas">
          {selectedPhone ? (
            <>
              {/* Chat Top Header */}
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setSelectedPhone(null)}
                    className="md:hidden"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft className="size-4" />
                  </Button>

                  {(() => {
                    const dossierData = selectedPhone
                      ? queryClient.getQueryData<AnyFixMe>([
                          'inbox-dossier',
                          selectedPhone,
                        ])
                      : null;
                    const activeCustomerName =
                      dossierData?.customer?.name ||
                      currentConversation?.customerName ||
                      selectedPhone;
                    return (
                      <>
                        <div
                          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white shadow-xs ${getAvatarColor(
                            activeCustomerName,
                          )}`}
                        >
                          {getInitials(activeCustomerName)}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-semibold text-on-surface">
                              {activeCustomerName}
                            </h3>
                            <Badge tone="success" dot size="sm">
                              WhatsApp Cloud
                            </Badge>
                            {currentConversation?.isHumanPaused && (
                              <Badge
                                tone="warning"
                                size="sm"
                                title={
                                  currentConversation?.handoverAt
                                    ? `Assigned ${formatRelativeTime(currentConversation.handoverAt)}`
                                    : 'Human support active'
                                }
                              >
                                <UserCheck className="size-3 shrink-0" />
                                <span>
                                  Assigned: {currentConversation?.assignedAgentName || 'Support Team'}
                                  {currentConversation?.assignedAgentRole ? ` (${currentConversation.assignedAgentRole})` : ''}
                                </span>
                              </Badge>
                            )}
                          </div>
                          <p className="truncate font-mono text-[11px] tabular-nums text-on-surface-variant">
                            {selectedPhone}
                          </p>
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => syncChatMutation.mutate()}
                    disabled={syncChatMutation.isPending}
                    title="Sync complete WhatsApp chat history (including messages sent from phone)"
                    className="hidden sm:inline-flex"
                  >
                    <RefreshCw className={`size-3.5 ${syncChatMutation.isPending ? 'animate-spin text-primary' : ''}`} />
                    <span>Sync Chat</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => toggleBotMutation.mutate()}
                    disabled={toggleBotMutation.isPending}
                    title={isBotActive ? 'Bot is ON — click to hand off to human agent' : 'Human mode — click to re-enable bot'}
                    className={`hidden sm:inline-flex ${
                      isBotActive
                        ? 'border-success/30 bg-success-soft/50 text-success hover:bg-warning-soft/50 hover:text-warning hover:border-warning/30'
                        : 'border-warning/30 bg-warning-soft/50 text-warning hover:bg-success-soft/50 hover:text-success hover:border-success/30'
                    }`}
                  >
                    {toggleBotMutation.isPending ? (
                      <RefreshCw className="size-3.5 animate-spin" />
                    ) : isBotActive ? (
                      <ToggleRight className="size-3.5" />
                    ) : (
                      <ToggleLeft className="size-3.5" />
                    )}
                    {isBotActive ? 'Bot Active' : 'Human Active'}
                  </Button>

                  <a
                    href={`tel:${selectedPhone}`}
                    className="inline-flex size-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-primary/10 hover:text-primary"
                    title="Call customer"
                    aria-label="Call customer"
                  >
                    <PhoneCall className="size-4" />
                  </a>

                  {currentConversation?.customerId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setSelectedCustomerIdForDrawer(currentConversation.customerId)}
                      title="View customer profile"
                      aria-label="View customer profile"
                    >
                      <User className="size-4" />
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant={isInspectorOpen ? 'secondary' : 'ghost'}
                    size="icon-sm"
                    onClick={() => setIsInspectorOpen(!isInspectorOpen)}
                    className="hidden lg:inline-flex"
                    title={isInspectorOpen ? 'Hide contact dossier' : 'Show contact dossier'}
                    aria-label={isInspectorOpen ? 'Hide contact dossier' : 'Show contact dossier'}
                  >
                    {isInspectorOpen ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
                  </Button>
                </div>
              </div>

              {/* ── Sub-header 24-Hour WhatsApp Service Window Banner ────── */}
              {is24hExpired && !dismissed24hWarnings[selectedPhone] && (
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-warning/30 bg-warning-soft/70 px-4 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AlertTriangle className="size-4 shrink-0 text-warning" />
                    <p className="text-[11px] leading-snug text-on-surface">
                      <span className="font-semibold">24-hour care window expired:</span>{' '}
                      Last customer message was{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {lastCustomerMsgAgeHours !== null ? `${Math.round(lastCustomerMsgAgeHours)}h` : ''} ago
                      </span>
                      . WhatsApp restricts free-form replies — wait for customer reply or initiate with an approved template.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() =>
                      setDismissed24hWarnings((prev) => ({
                        ...prev,
                        [selectedPhone]: true,
                      }))
                    }
                    title="Dismiss alert"
                    aria-label="Dismiss alert"
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              )}

              {/* Messages Scroll Area */}
              <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                {isLoadingMessages ? (
                  <div className="flex items-center justify-center py-16">
                    <RefreshCw className="size-5 animate-spin text-primary" />
                  </div>
                ) : messagesUnavailable ? (
                  <LoadProblem what="this conversation" onRetry={() => void refetchMessages()} />
                ) : safeMessages.length === 0 ? (
                  <EmptyState
                    className="my-8"
                    icon={<MessageSquare className="size-6" />}
                    title="No messages in this conversation yet"
                    description="Send a message below to assist this customer via WhatsApp."
                  />
                ) : (
                  safeMessages.map((m: AnyFixMe, index: number) => {
                    const isOperator =
                      m.sender === 'MANAGER' ||
                      m.sender === 'OPERATOR' ||
                      m.sender === 'STAFF' ||
                      m.sender === 'AGENT';
                    const isSystem = m.sender === 'SYSTEM';
                    const isOurSide = isOperator || isSystem;
                    const autoBadge = getAutomatedBadge(m.automatedType, m.body);

                    const prevMsg = index > 0 ? safeMessages[index - 1] : null;
                    const showDateSep =
                      !prevMsg ||
                      getDateSeparator(m.createdAt) !== getDateSeparator(prevMsg.createdAt);

                    return (
                      <React.Fragment key={m.id || index}>
                        {showDateSep && (
                          <div className="my-3 flex items-center justify-center">
                            <span className="rounded-full border border-border bg-card px-3 py-0.5 text-[10px] font-semibold text-on-surface-variant shadow-xs">
                              {getDateSeparator(m.createdAt)}
                            </span>
                          </div>
                        )}

                        <div className={`group/msg relative flex ${isOurSide ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`relative max-w-[85%] rounded-xl px-3.5 py-2 shadow-xs transition-all sm:max-w-[70%] ${
                              isOurSide
                                ? 'rounded-br-xs bg-primary text-white'
                                : 'rounded-bl-xs border border-border bg-card text-on-surface'
                            }`}
                          >
                            {isOurSide && (
                              <button
                                type="button"
                                onClick={() => setMessageToDelete(m.id)}
                                className="absolute -left-8 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-danger opacity-0 transition-opacity hover:bg-danger-soft group-hover/msg:opacity-100"
                                title="Delete message"
                                aria-label="Delete message"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            )}

                            {autoBadge && (
                              <div className="mb-1 flex items-center gap-1.5 border-b border-white/20 pb-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-sky-100">
                                <autoBadge.icon className="size-3" />
                                <span>{autoBadge.label}</span>
                              </div>
                            )}

                            {m.body?.startsWith('[Media Attachment]') ? (
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-2 rounded-lg bg-black/10 p-2 dark:bg-white/10">
                                  <ImageIcon className="size-4" />
                                  <span className="text-xs font-semibold">Media File Attached</span>
                                </div>
                                {m.body.length > 18 && (
                                  <p className="whitespace-pre-wrap break-words text-xs sm:text-[0.8125rem]">
                                    {renderMessageBody(m.body.substring(19))}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <p className="whitespace-pre-wrap break-words text-xs leading-relaxed sm:text-[0.8125rem]">
                                {renderMessageBody(m.body || '')}
                              </p>
                            )}

                            <div
                              className={`mt-1 flex items-center justify-end gap-1.5 ${
                                isOurSide ? 'text-sky-100/90' : 'text-on-surface-variant'
                              }`}
                            >
                              {isSystem && !autoBadge && (
                                <span className="rounded bg-black/10 px-1 text-[0.6875rem] font-semibold uppercase tracking-wider dark:bg-white/10">
                                  Bot
                                </span>
                              )}
                              <span className="font-mono text-[0.6875rem] tabular-nums">
                                {new Date(m.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {isOurSide && (
                                <CheckCheck className="size-3.5 text-white/90" />
                              )}
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* ── Canned Responses Quick Bar ────────────────────────────── */}
              <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-border bg-card px-4 py-2">
                <span className="mr-1 flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  <Sparkles className="size-3.5 text-primary" />
                  Quick:
                </span>
                {quickResponses.map((qr: AnyFixMe) => (
                  <button
                    key={qr.label}
                    type="button"
                    onClick={() => setInput(qr.text)}
                    className="cursor-pointer whitespace-nowrap rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-on-surface-variant transition-colors hover:border-primary/30 hover:bg-primary/10 hover:text-primary"
                  >
                    {qr.label}
                  </button>
                ))}
              </div>

              {/* ── Input Composer Area ───────────────────────────────────── */}
              <div className="relative shrink-0 border-t border-border bg-card p-3">
                {media && (
                  <div className="relative mb-2.5 flex w-max items-center gap-3 rounded-xl border border-border bg-muted/40 p-2 pr-10">
                    <button
                      type="button"
                      onClick={removeMedia}
                      aria-label="Remove attachment"
                      className="absolute right-2 top-2 cursor-pointer rounded-md bg-muted p-1 text-on-surface-variant hover:text-on-surface"
                    >
                      <X className="size-3" />
                    </button>
                    {mediaPreview ? (
                      <img src={mediaPreview} alt="Preview" className="size-12 rounded-lg object-cover" />
                    ) : (
                      <div className="flex size-12 items-center justify-center rounded-lg bg-muted">
                        <FileText className="size-5 text-on-surface-variant" />
                      </div>
                    )}
                    <div className="flex min-w-0 flex-col pr-4">
                      <span
                        className="max-w-[200px] truncate text-xs font-semibold text-on-surface"
                        title={mediaName || 'Attachment'}
                      >
                        {mediaName || 'Attachment Ready'}
                      </span>
                      <span className="font-mono text-[10px] text-on-surface-variant">
                        {mediaType?.split('/')[1]?.toUpperCase() || 'FILE'}
                      </span>
                    </div>
                  </div>
                )}

                {showEmojiPicker && (
                  <div className="absolute bottom-[76px] left-3 z-50 shadow-xl" ref={emojiPickerRef}>
                    <EmojiPicker onEmojiClick={onEmojiClick} theme={Theme.AUTO} />
                  </div>
                )}

                <form onSubmit={handleSend} className="flex items-end gap-2">
                  <div className="flex items-center gap-0.5 pb-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      title="Add emoji"
                      aria-label="Add emoji"
                    >
                      <Smile className="size-4" />
                    </Button>

                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      className="hidden"
                      accept="image/*,application/pdf"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach image or document"
                      aria-label="Attach image or document"
                    >
                      <Paperclip className="size-4" />
                    </Button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={
                        is24hExpired
                          ? '24h window closed — choose a quick template or wait for reply'
                          : media
                          ? 'Add an optional caption...'
                          : 'Type a reply to customer... (Enter to send)'
                      }
                      className="max-h-32 w-full resize-none rounded-lg border border-input bg-background px-3.5 py-2 text-xs text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20 sm:text-sm"
                    />
                  </div>

                  <Button
                    type="submit"
                    size="icon"
                    disabled={(!input.trim() && !media) || sendMutation.isPending}
                    className="mb-0.5 shrink-0"
                    title="Send message"
                    aria-label="Send message"
                  >
                    {sendMutation.isPending ? (
                      <RefreshCw className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <EmptyState
                className="max-w-md border-border bg-card shadow-xs"
                icon={<MessageSquare className="size-6 text-primary" />}
                title="Customer Care Portal"
                description='Select a customer conversation from the left or click "+" to start assisting customers directly.'
                action={
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant">
                    <ShieldCheck className="size-3.5 text-primary" />
                    <span>Secure customer messaging integrated with WhatsApp Cloud API</span>
                  </div>
                }
              />
            </div>
          )}
        </div>

        {/* ── Column 3: Customer Dossier / Inspector Panel ───────────────────── */}
        {selectedPhone && isInspectorOpen && (
          <div className="hidden h-full min-h-0 shrink-0 lg:flex">
            <VisitSheet
              key={selectedPhone}
              layout="pane"
              phone={selectedPhone}
              closeOnEscape={false}
              onClose={() => setIsInspectorOpen(false)}
            />
          </div>
        )}
      </div>

      {/* ── Start New Chat Modal ──────────────────────────────────────────────── */}
      <Dialog flush size="md" open={isNewChatModalOpen} onOpenChange={setIsNewChatModalOpen}>
        <DialogHeader onClose={() => setIsNewChatModalOpen(false)}>
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <MessageSquare className="size-4" />
            </div>
            <div>
              <DialogTitle>Start New Conversation</DialogTitle>
              <DialogDescription>Send a direct WhatsApp message to any customer.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <DialogBody>
          <form
            id="new-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const phoneInput = form.elements.namedItem('phone') as HTMLInputElement;
              const messageInput = form.elements.namedItem('initialMessage') as HTMLTextAreaElement;

              const phone = phoneInput?.value?.trim();
              const initialMsg = messageInput?.value?.trim();

              if (!phone) {
                toast.error('Please enter a valid phone number');
                return;
              }

              setIsNewChatModalOpen(false);
              setSelectedPhone(phone);

              if (initialMsg) {
                sendMutation.mutate({ text: initialMsg });
              }
            }}
            className="space-y-4"
          >
            <Field
              label="Customer Phone Number"
              required
              hint="Include country code (e.g. +27, +1, +44) for international delivery."
            >
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant" />
                <Input
                  name="phone"
                  type="tel"
                  placeholder="e.g. +1 555-0199 or 0821234567"
                  required
                  autoFocus
                  className="pl-9 font-mono"
                />
              </div>
            </Field>

            <Field label="Initial Message (Optional)">
              <Textarea
                name="initialMessage"
                rows={3}
                placeholder="Type an opening message to send immediately..."
              />
            </Field>
          </form>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => setIsNewChatModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="new-chat-form" size="sm">
            Open Conversation
          </Button>
        </DialogFooter>
      </Dialog>

      {/* ── Image Lightbox Modal ──────────────────────────────────────────────── */}
      <Dialog
        flush
        size="xl"
        open={!!previewImageModal}
        onOpenChange={(open) => {
          if (!open) setPreviewImageModal(null);
        }}
      >
        <DialogHeader onClose={() => setPreviewImageModal(null)}>
          <DialogTitle>Attachment Preview</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex items-center justify-center bg-muted/30 p-4">
          {previewImageModal && (
            <img
              src={previewImageModal}
              alt="Attachment Preview"
              className="max-h-[75vh] max-w-full rounded-lg object-contain"
            />
          )}
        </DialogBody>
      </Dialog>

      {/* ── Delete Message Confirmation Modal ─────────────────────────────────── */}
      <ConfirmModal
        isOpen={!!messageToDelete}
        onClose={() => setMessageToDelete(null)}
        onConfirm={confirmDelete}
        title="Delete Message"
        description="Are you sure you want to delete this message for everyone? This action cannot be undone."
        confirmText="Delete for Everyone"
        variant="danger"
        isLoading={isDeleting}
      />

      {/* ── Same visit and customer drawer as the Live Board, Schedule and Customers ── */}
      {selectedCustomerIdForDrawer && (
        <VisitSheet
          key={selectedCustomerIdForDrawer}
          customerId={selectedCustomerIdForDrawer}
          onClose={() => setSelectedCustomerIdForDrawer(null)}
        />
      )}
      </FeatureGuard>
    </AdminLayout>
  );
}
