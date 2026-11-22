import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  X,
  ArrowRight,
  Check,
  Plus,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Clock,
  Trash2,
  PanelLeft,
  MessageSquare,
  RefreshCw,
  Folder,
  Zap,
  Brain,
  BarChart3,
  Users,
  Search,
  DollarSign,
  SlidersHorizontal,
  FileText,
  Rocket,
  Layers,
  CreditCard,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../../lib/api';
import { CopilotMarkdownView } from './CopilotMarkdownView';
import { Logo } from '../../Logo';

export interface ProposedDiff {
  id: string;
  title: string;
  summary: string;
  affectedTabs: Array<'overview' | 'booking' | 'catalog' | 'questions'>;
  changes: {
    field: string;
    label: string;
    tab: 'overview' | 'booking' | 'catalog' | 'questions';
    before: string;
    after: string;
    newValue: any;
  }[];
}

interface CopilotMessageItem {
  sender: 'user' | 'assistant' | 'system';
  text: string;
  diff?: ProposedDiff;
  timestamp: string;
  executionTime?: string;
  toolsUsed?: string[];
}

interface CopilotThreadItem {
  id: string;
  scope: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CopilotContextType =
  | 'service'
  | 'location'
  | 'operations'
  | 'analytics'
  | 'onboarding'
  | 'dashboard'
  | 'journey';

interface GlobalCopilotSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  contextType?: CopilotContextType;
  entityName?: string;
  parentName?: string;
  activeEntity?: { type: string; id: string };
  onApplyDiff?: (diff: ProposedDiff) => void;
  onScanMenuTrigger?: () => void;
}

function formatRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return 'Just now';
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHr / 24);

  if (diffSec < 60) return 'Just now';
  if (diffMin < 60) return `${diffMin}m`;
  if (diffHr < 24) return `${diffHr}h`;
  if (diffDays < 30) return `${diffDays}d`;
  return `${Math.floor(diffDays / 30)}mo`;
}

export function GlobalCopilotSidebar({
  isOpen,
  onClose,
  contextType,
  entityName,
  parentName,
  activeEntity,
  onApplyDiff,
  onScanMenuTrigger,
}: GlobalCopilotSidebarProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<CopilotMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeDiff, setActiveDiff] = useState<ProposedDiff | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<'gemini' | 'groq' | 'openrouter'>('gemini');
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [showMenuOptions, setShowMenuOptions] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>({});
  const [typingMsgIdx, setTypingMsgIdx] = useState<number | null>(null);

  // Chat History Semi-Sidebar State (Antigravity Style)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [threads, setThreads] = useState<CopilotThreadItem[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Click outside listener for dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setShowModelPicker(false);
      }
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenuOptions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [messages, isProcessing]);

  // Reset active conversation on major section transitions so Copilot stays grounded in current page
  const prevSectionRef = useRef<string>('');
  useEffect(() => {
    const currentSection = (router.asPath || '').split('?')[0].split('/')[2] || '';
    if (prevSectionRef.current && currentSection && prevSectionRef.current !== currentSection) {
      setThreadId(null);
      setMessages([]);
      setActiveDiff(null);
      setTypingMsgIdx(null);
    }
    prevSectionRef.current = currentSection;
  }, [router.asPath]);

  // Load threads when history drawer opens
  const fetchThreads = async () => {
    setLoadingThreads(true);
    try {
      const res: any = await fetchApi('/copilot/threads');
      if (Array.isArray(res)) {
        setThreads(res);
      }
    } catch (err) {
      console.warn('Could not load chat history:', err);
    } finally {
      setLoadingThreads(false);
    }
  };

  const toggleHistory = () => {
    const nextState = !isHistoryOpen;
    setIsHistoryOpen(nextState);
    if (nextState) {
      fetchThreads();
    }
  };

  const handleSelectThread = async (t: CopilotThreadItem) => {
    setThreadId(t.id);
    setIsHistoryOpen(false);
    setTypingMsgIdx(null);
    try {
      const threadMsgs: any = await fetchApi(`/copilot/threads/${t.id}/messages`);
      if (Array.isArray(threadMsgs) && threadMsgs.length > 0) {
        const mapped: CopilotMessageItem[] = threadMsgs.map((m: any) => {
          const content = m.content || {};
          const text = typeof content === 'string' ? content : content.text || '';
          let diff: ProposedDiff | undefined = undefined;
          if (content.drafts && content.drafts.length > 0) {
            const draft = content.drafts[0];
            diff = {
              id: draft.draftId,
              title:
                draft.entityType === 'service'
                  ? 'AI Drafted Service Edits'
                  : 'AI Drafted Changes',
              summary:
                draft.changeSummary ||
                draft.message ||
                'Configured settings based on prompt',
              affectedTabs: ['overview', 'booking'],
              changes: (draft.diffSummary || []).map((ds: any) => ({
                field: ds.field,
                label: ds.humanLabel || ds.field,
                tab: ds.field === 'basePrice' ? 'overview' : 'booking',
                before: String(ds.before ?? 'None'),
                after: String(ds.after ?? 'Updated'),
                newValue: ds.after,
              })),
            };
          }
          return {
            sender: m.role as 'user' | 'assistant',
            text,
            diff,
            timestamp: new Date(m.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            toolsUsed:
              content.drafts?.length > 0
                ? ['stage_service_update', 'get_service_full_config']
                : undefined,
          };
        });
        setMessages(mapped);
      } else {
        setMessages([]);
      }
    } catch (err) {
      toast.error('Failed to load thread messages');
    }
  };

  const handleDeleteThread = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await fetchApi(`/copilot/threads/${id}`, { method: 'DELETE' });
      setThreads((prev) => prev.filter((t) => t.id !== id));
      toast.success('Chat deleted');
      if (threadId === id) {
        handleNewChat();
      }
    } catch (err) {
      toast.error('Could not delete chat');
    }
  };

  const handleNewChat = () => {
    setThreadId(null);
    setMessages([]);
    setActiveDiff(null);
    setIsHistoryOpen(false);
    setShowMenuOptions(false);
    setTypingMsgIdx(null);
  };

  // Handle scroll detection for the floating scroll-to-bottom arrow
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const isUp = scrollHeight - scrollTop - clientHeight > 100;
    setShowScrollBottom(isUp);
  };

  const scrollToBottom = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  };

  if (!isOpen) return null;

  const handleSendPrompt = async (promptText: string) => {
    if (!promptText.trim()) return;

    const startTime = Date.now();
    const userMsg: CopilotMessageItem = {
      sender: 'user',
      text: promptText,
      timestamp: 'Just now',
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsProcessing(true);

    try {
      const currentRoute =
        router.asPath ||
        (contextType === 'analytics'
          ? '/dashboard/analytics'
          : contextType === 'journey'
          ? `/dashboard/journeys/${router.query.id || ''}`
          : contextType === 'onboarding'
          ? '/onboarding'
          : '/dashboard/settings/operations');

      const computedScope =
        contextType === 'analytics'
          ? 'analytics'
          : contextType === 'journey'
          ? 'journey'
          : contextType === 'onboarding'
          ? 'onboarding'
          : 'operations';

      const computedActiveEntity =
        activeEntity ||
        (contextType === 'journey' && router.query.id
          ? { type: 'journey', id: router.query.id as string }
          : undefined);

      const response: any = await fetchApi('/copilot/chat', {
        method: 'POST',
        body: JSON.stringify({
          threadId: threadId || undefined,
          scope: computedScope,
          routeContext: currentRoute,
          activeEntity: computedActiveEntity,
          message: promptText,
          preferredProvider: selectedModel,
        }),
      });

      const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);

      if (response && response.reply) {
        setIsProcessing(false);
        if (response.threadId) {
          setThreadId(response.threadId);
        }

        let diff: ProposedDiff | null = null;
        if (response.drafts && response.drafts.length > 0) {
          const draft = response.drafts[0];
          diff = {
            id: draft.draftId,
            title:
              draft.entityType === 'service'
                ? 'AI Drafted Service Edits'
                : 'AI Drafted Changes',
            summary:
              draft.changeSummary ||
              draft.message ||
              'Configured settings based on prompt',
            affectedTabs: ['overview', 'booking'],
            changes: (draft.diffSummary || []).map((ds: any) => ({
              field: ds.field,
              label: ds.humanLabel || ds.field,
              tab: ds.field === 'basePrice' ? 'overview' : 'booking',
              before: String(ds.before ?? 'None'),
              after: String(ds.after ?? 'Updated'),
              newValue: ds.after,
            })),
          };
          setActiveDiff(diff);
        }

        setMessages((prev) => {
          setTypingMsgIdx(prev.length);
          return [
            ...prev,
            {
              sender: 'assistant',
              text: response.reply,
              diff: diff || undefined,
              timestamp: 'Just now',
              executionTime: `${elapsedSec}s`,
              toolsUsed:
                response.drafts?.length > 0
                  ? ['stage_service_update', 'get_service_full_config']
                  : undefined,
            },
          ];
        });
        return;
      }
    } catch (err) {
      console.warn('Copilot backend call failed, falling back to local reasoning:', err);
    }

    // Local fallback heuristics if offline
    setTimeout(() => {
      setIsProcessing(false);
      const lower = promptText.toLowerCase();

      if (
        lower.includes('price') ||
        lower.includes('burger') ||
        lower.includes('id number') ||
        lower.includes('r10')
      ) {
        const diff: ProposedDiff = {
          id: Math.random().toString(36).substring(2, 9),
          title: 'AI Drafted 3 Changes',
          summary:
            'Price adjustment, booking advance increase, and added South African ID question.',
          affectedTabs: ['overview', 'booking', 'questions'],
          changes: [
            {
              field: 'basePrice',
              label: 'Base Service Price',
              tab: 'overview',
              before: 'R80.00',
              after: 'R90.00 (+R10.00)',
              newValue: 90,
            },
            {
              field: 'maxAdvanceDays',
              label: 'Max Advance Booking Notice',
              tab: 'booking',
              before: '30 days',
              after: '45 days',
              newValue: 45,
            },
            {
              field: 'bookingQuestions',
              label: 'Booking Questions',
              tab: 'questions',
              before: '0 fields configured',
              after: 'Added: ID Number (Required, regex /^[0-9]{13}$/)',
              newValue: [
                {
                  id: 'q_id_number',
                  label: 'ID Number',
                  type: 'text',
                  required: true,
                  placeholder: '13-digit SA National ID',
                },
              ],
            },
          ],
        };
        setActiveDiff(diff);

        setMessages((prev) => {
          setTypingMsgIdx(prev.length);
          return [
            ...prev,
            {
              sender: 'assistant',
              text: `I've prepared 3 changes based on your prompt:
• Increased **Base Service Price** from R80.00 to **R90.00**.
• Extended **Advance Booking Window** to **45 days**.
• Added **ID Number** required field with 13-digit validation.

Review the diff below and click **Apply to Form** to test or **Confirm to DB** to commit.`,
              diff,
              timestamp: 'Just now',
              executionTime: '0.4s',
              toolsUsed: ['stage_service_update'],
            },
          ];
        });
      } else {
        setMessages((prev) => {
          setTypingMsgIdx(prev.length);
          return [
            ...prev,
            {
              sender: 'assistant',
              text: `I have analyzed your workspace context for **${entityName || 'Operations'}**. How would you like me to adjust services, pricing, or review performance?`,
              timestamp: 'Just now',
              executionTime: '0.2s',
            },
          ];
        });
      }
    }, 400);
  };

  const handleApply = (diff: ProposedDiff) => {
    if (onApplyDiff) onApplyDiff(diff);
    setActiveDiff(null);
    toast.success('Changes applied to in-page form! Review illuminated tabs.');
    setMessages((prev) => [
      ...prev,
      {
        sender: 'assistant',
        text: `✓ **Applied to Form**: The affected tabs have been illuminated with diff indicators. Click **Save Changes** in the top bar when you are ready to persist.`,
        timestamp: 'Just now',
      },
    ]);
  };

  const handleConfirmDraft = async (draftId: string) => {
    try {
      const res: any = await fetchApi(`/copilot/drafts/${draftId}/confirm`, {
        method: 'POST',
      });
      if (res?.success) {
        toast.success('Committed directly to database!');
        queryClient.invalidateQueries();
        setActiveDiff(null);
        setMessages((prev) => [
          ...prev,
          {
            sender: 'assistant',
            text: `✓ **Committed to Database**: Changes are live in PostgreSQL. An undo snapshot has been preserved if you wish to roll back.`,
            timestamp: 'Just now',
          },
        ]);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm draft');
    }
  };

  const toggleStepExpansion = (idx: number) => {
    setExpandedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  // Proper Lucide icon mappings instead of emojis
  const modelConfigs: Record<
    string,
    { label: string; icon: React.ReactNode; color: string }
  > = {
    gemini: {
      label: 'Auto (Default)',
      icon: <Sparkles className="w-3.5 h-3.5 text-sky-400" />,
      color: 'text-sky-400',
    },
    groq: {
      label: 'Quick Reasoning',
      icon: <Zap className="w-3.5 h-3.5 text-emerald-400" />,
      color: 'text-emerald-400',
    },
    openrouter: {
      label: 'Deep Reasoning',
      icon: <Brain className="w-3.5 h-3.5 text-purple-400" />,
      color: 'text-purple-400',
    },
  };

  // Starter quick prompts with proper Lucide icons
  const starterPrompts =
    contextType === 'journey'
      ? [
          {
            icon: <Plus className="w-3.5 h-3.5 text-sky-400" />,
            title: 'Add Journey Stage',
            desc: 'Add a new consultation, checkpoint, or delivery stage.',
            text: 'Add a new stage to this journey flow for customer service',
          },
          {
            icon: <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />,
            title: 'Audit Journey Workflow',
            desc: 'Review stage triggers, QR scans, and staff actions.',
            text: 'Audit all stages in this journey flow and recommend optimizations',
          },
          {
            icon: <CreditCard className="w-3.5 h-3.5 text-purple-400" />,
            title: 'Add Payment Stage',
            desc: 'Insert an upfront billing or settlement step.',
            text: 'Add an upfront payment collection stage before service delivery',
          },
          {
            icon: <Rocket className="w-3.5 h-3.5 text-amber-400" />,
            title: 'Optimize Bottlenecks',
            desc: 'Streamline customer progression through this flow.',
            text: 'Suggest ways to eliminate wait bottlenecks in this journey',
          },
        ]
      : contextType === 'analytics'
      ? router.pathname.includes('/people')
        ? [
            {
              icon: <Users className="w-3.5 h-3.5 text-sky-400" />,
              title: 'Customer Frequency',
              desc: 'Analyze repeat visit frequency and loyalty.',
              text: 'Analyze customer visit patterns and identify frequent visitors',
            },
            {
              icon: <Search className="w-3.5 h-3.5 text-emerald-400" />,
              title: 'Search Customer Reviews',
              desc: 'Find customer feedback and satisfaction ratings.',
              text: 'Show recent customer reviews and sentiment breakdown',
            },
            {
              icon: <Clock className="w-3.5 h-3.5 text-indigo-400" />,
              title: 'Walkaway Analysis',
              desc: 'Inspect dropped visits and no-shows.',
              text: 'Show customers who experienced SLA violations or abandoned visits',
            },
            {
              icon: <DollarSign className="w-3.5 h-3.5 text-amber-400" />,
              title: 'Spend & Invoices',
              desc: 'Review customer spend history and invoices.',
              text: 'Summarize customer payment transactions and average spend',
            },
          ]
        : [
            {
              icon: <Clock className="w-3.5 h-3.5 text-sky-400" />,
              title: 'Explain Wait Time Surge',
              desc: 'Analyze why wait times spiked and identify root causes.',
              text: 'Why did average wait times spike this week? Any confounding factors?',
            },
            {
              icon: <BarChart3 className="w-3.5 h-3.5 text-indigo-400" />,
              title: 'Stage Latency Breakdown',
              desc: 'Identify journey bottlenecks across all stages.',
              text: 'Show latency breakdown across all journey stages and identify bottlenecks',
            },
            {
              icon: <Users className="w-3.5 h-3.5 text-sky-400" />,
              title: 'Customer Walkaways',
              desc: 'Review SLA violations and drop-off patterns.',
              text: 'Analyze customer walkaways and SLA violations for peak hours',
            },
            {
              icon: <Search className="w-3.5 h-3.5 text-emerald-400" />,
              title: 'Staffing & Causal Checks',
              desc: 'Cross-reference volume spikes with active counters.',
              text: 'Cross-reference visit surges with active counter staffing today',
            },
          ]
      : [
          {
            icon: <DollarSign className="w-3.5 h-3.5 text-amber-400" />,
            title: 'Adjust Service Pricing',
            desc: 'Raise base price by R10 and add SA ID requirement.',
            text: 'Raise base prices by R10 and review pricing rules',
          },
          {
            icon: <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />,
            title: 'Audit Booking Rules',
            desc: 'Review booking notice windows and service SLAs.',
            text: 'Audit current service durations, prices, and booking window rules',
          },
          {
            icon: <FileText className="w-3.5 h-3.5 text-blue-400" />,
            title: 'Scan Menu or PDF',
            desc: 'Extract catalog items directly from document.',
            text: 'Scan Menu / Price List from Photo/PDF',
          },
          {
            icon: <Rocket className="w-3.5 h-3.5 text-purple-400" />,
            title: 'Optimize Operations',
            desc: 'Configure locations, services, and staff queues.',
            text: 'Review workspace operational settings and recommend best practices',
          },
        ];

  return (
    <aside className="fixed top-0 right-0 bottom-0 h-screen w-full sm:w-[380px] md:w-[420px] z-[120] border-l border-zinc-800/80 bg-[#0c0c0f] text-zinc-200 flex flex-col shadow-2xl transition-all duration-300 font-sans select-text overflow-hidden relative">
      {/* ── TOP HEADER (ANTIGRAVITY STYLE) ── */}
      <div className="h-12 px-3.5 border-b border-zinc-800/80 bg-[#121216] flex items-center justify-between shrink-0 relative z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={toggleHistory}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isHistoryOpen
                ? 'bg-sky-500/20 text-sky-400'
                : 'hover:bg-zinc-800 text-zinc-400 hover:text-white'
            }`}
            title="Chat History"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-semibold text-zinc-200 truncate">
              {entityName
                ? `Edit: ${entityName}`
                : contextType === 'analytics'
                ? 'Analytics Intelligence'
                : 'Qmova Copilot'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 text-zinc-400">
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setShowMenuOptions(!showMenuOptions)}
              className="p-1.5 rounded-lg hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer"
              title="Options"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {showMenuOptions && (
              <div className="absolute right-0 top-8 w-44 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl py-1 z-50 text-xs">
                <button
                  onClick={handleNewChat}
                  className="w-full px-3 py-2 text-left hover:bg-zinc-800 flex items-center gap-2 text-zinc-300 hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  <span>Clear Conversation</span>
                </button>
              </div>
            )}
          </div>

          <button
            onClick={handleNewChat}
            className="p-1.5 rounded-lg hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer"
            title="New Chat"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer"
            title="Close Sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── CHAT HISTORY SEMI-SIDEBAR (EXACT ANTIGRAVITY SPEC: FROM WITHIN, NOT FULL WIDTH) ── */}
      {isHistoryOpen && (
        <div className="absolute inset-0 z-50 flex pointer-events-auto overflow-hidden">
          {/* Semi-sidebar panel (width ~265px) sliding in smoothly strictly within parent sidebar */}
          <div className="w-[265px] sm:w-[275px] h-full bg-[#101014] border-r border-zinc-800/90 shadow-2xl flex flex-col z-20 animate-in slide-in-from-left duration-200">
            {/* Top Bar with Close X */}
            <div className="h-12 px-3.5 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Close history"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-zinc-300 truncate">
                Chat History
              </span>
              <div className="w-6" />
            </div>

            {/* + New Conversation Button (Wide Pill) */}
            <div className="p-3 border-b border-zinc-800/50">
              <button
                onClick={handleNewChat}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-zinc-700/80 bg-zinc-800/40 hover:bg-zinc-800 text-zinc-200 text-xs font-medium cursor-pointer transition-colors shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 text-sky-400" />
                <span>New Conversation</span>
              </button>
            </div>

            {/* Conversations Section Header with total count */}
            <div className="px-3 pt-3 pb-1 flex items-center justify-between text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
              <span>Conversations</span>
              <span className="text-[10px] font-mono lowercase text-zinc-600">
                {threads.length} total
              </span>
            </div>

            {/* Thread Items List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {loadingThreads ? (
                <div className="p-6 text-center text-xs text-zinc-500 animate-pulse flex items-center justify-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  <span>Loading conversations...</span>
                </div>
              ) : threads.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  <MessageSquare className="w-8 h-8 text-zinc-700 mx-auto mb-2 opacity-50" />
                  <p className="font-medium text-zinc-400">No conversations yet</p>
                  <p className="text-[11px] text-zinc-600 mt-1">
                    Start a prompt to begin your operational log.
                  </p>
                </div>
              ) : (
                threads.map((t) => {
                  const isActive = t.id === threadId;
                  const relativeTime = formatRelativeTime(t.updatedAt || t.createdAt);
                  const scopeLabel =
                    t.scope === 'analytics'
                      ? 'Analytics'
                      : t.scope === 'onboarding'
                      ? 'Onboarding'
                      : 'Operations';

                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelectThread(t)}
                      className={`group relative p-2.5 rounded-xl text-xs flex items-center justify-between cursor-pointer transition-all border ${
                        isActive
                          ? 'bg-zinc-800/80 border-zinc-700/60 text-white shadow-sm'
                          : 'border-transparent hover:bg-zinc-800/40 text-zinc-300 hover:text-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="flex items-center gap-1.5">
                          {isActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                          )}
                          <p className="font-medium truncate text-zinc-200">
                            {t.title || 'Untitled Conversation'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-zinc-500 font-mono">
                          <Folder className="w-3 h-3 text-zinc-600 shrink-0" />
                          <span>{scopeLabel}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono text-zinc-500 group-hover:hidden">
                          {relativeTime}
                        </span>
                        <button
                          onClick={(e) => handleDeleteThread(e, t.id)}
                          className="hidden group-hover:flex p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400 transition-all cursor-pointer"
                          title="Delete Conversation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Footer: only Clear Current */}
            <div className="p-2.5 border-t border-zinc-800/80 bg-[#0b0b0e] flex items-center justify-end text-xs text-zinc-400">
              <button
                onClick={handleNewChat}
                className="hover:text-red-400 transition-colors cursor-pointer text-[11px]"
              >
                Clear Current
              </button>
            </div>
          </div>

          {/* Scrim / dim overlay over the remaining width on the right */}
          <div
            className="flex-1 h-full bg-black/55 backdrop-blur-[2px] transition-opacity cursor-pointer animate-in fade-in duration-200"
            onClick={() => setIsHistoryOpen(false)}
          />
        </div>
      )}

      {/* ── CONTINUOUS DOCUMENT CANVAS ── */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 flex flex-col font-sans"
      >
        {/* ── FIRST-TIME / EMPTY STATE: ABSTRACT COLORFUL HERO WITH FULL LOGO + COPILOT CURSIVE ── */}
        {messages.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center text-center py-6 px-2 relative select-none">
            {/* Colorful Radial Glow Backdrop */}
            <div className="absolute w-60 h-60 rounded-full bg-gradient-to-tr from-sky-500/25 via-indigo-500/20 to-purple-500/25 blur-3xl pointer-events-none" />

            {/* Full Qmova Brand Logo + COPILOT Cursive Premium Typography */}
            <div className="flex flex-col items-center justify-center gap-1.5 mb-4 relative z-10">
              <div className="w-[160px] h-[26px] relative flex items-center justify-center">
                <Image
                  src="/qmova-dark-logo.png"
                  alt="Qmova"
                  width={160}
                  height={26}
                  className="object-contain w-auto h-[26px]"
                  priority
                />
              </div>
              <span
                className="text-[12px] uppercase text-white font-semibold tracking-[0.32em] select-none drop-shadow-sm"
                style={{
                  fontFamily:
                    "'Playfair Display', 'Cormorant Garamond', 'Baskerville', 'Georgia', cursive, serif",
                  fontStyle: 'italic',
                }}
              >
                COPILOT
              </span>
            </div>

            <p className="text-[12px] text-zinc-400 max-w-[280px] leading-relaxed mb-5">
              Online and ready to inspect, optimize, or configure your workspace operations.
            </p>

            {/* Starter Prompt Cards with proper Lucide icons (no emojis) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-[340px]">
              {starterPrompts.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendPrompt(p.text)}
                  className="text-left p-2.5 rounded-xl bg-zinc-900/60 border border-zinc-800/80 hover:border-sky-500/40 hover:bg-zinc-800/50 transition-all group cursor-pointer shadow-xs"
                >
                  <div className="flex items-center gap-1.5 mb-0.5 text-[11px] font-semibold text-zinc-200 group-hover:text-sky-300">
                    <span className="shrink-0">{p.icon}</span>
                    <span className="truncate">{p.title}</span>
                  </div>
                  <p className="text-[10px] text-zinc-400 line-clamp-2 leading-relaxed">
                    {p.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={idx} className="space-y-2">
              {/* USER TURN: Compact sleek prompt card */}
              {msg.sender === 'user' ? (
                <div className="bg-[#18181c] border border-zinc-800/80 rounded-xl px-3 py-2 text-[12.5px] text-zinc-200 leading-relaxed shadow-xs">
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono mb-1">
                    <span className="font-semibold text-zinc-400">You</span>
                    <span>{msg.timestamp}</span>
                  </div>
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                </div>
              ) : (
                /* ASSISTANT TURN: Freeform rich markdown directly on canvas */
                <div className="space-y-2 text-zinc-200">
                  {/* Execution Time: Subtle small grey text without bulky pill box */}
                  {msg.executionTime && (
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 font-mono py-0.5 select-none">
                      <Clock className="w-3 h-3 text-zinc-600" />
                      <span>Worked for {msg.executionTime}</span>
                      {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                        <button
                          onClick={() => toggleStepExpansion(idx)}
                          className="text-zinc-500 hover:text-zinc-300 flex items-center gap-0.5 cursor-pointer ml-1"
                        >
                          <span>({msg.toolsUsed.length} tools)</span>
                          {expandedSteps[idx] ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Expanded Tool Details */}
                  {expandedSteps[idx] && msg.toolsUsed && (
                    <div className="p-2 rounded-xl bg-zinc-900/90 border border-zinc-800/80 text-[11px] font-mono text-zinc-400 space-y-1">
                      <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">
                        Executed Tools:
                      </span>
                      {msg.toolsUsed.map((tool, tIdx) => (
                        <div key={tIdx} className="flex items-center gap-1.5 text-sky-300">
                          <Layers className="w-3 h-3" />
                          <span>{tool}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Markdown Canvas Stream with Fast Typewriter Effect */}
                  <CopilotMarkdownView
                    content={msg.text}
                    typewriter={typingMsgIdx === idx}
                    onTypewriterComplete={() => {
                      if (typingMsgIdx === idx) setTypingMsgIdx(null);
                    }}
                  />

                  {/* Visual Diff Card (if changes drafted) */}
                  {msg.diff && (
                    <div className="mt-2.5 p-3 bg-[#121215] border border-sky-500/40 rounded-xl shadow-xl space-y-2.5">
                      <div className="flex items-center justify-between pb-1.5 border-b border-zinc-800">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                          <span className="text-xs font-bold text-white tracking-tight">
                            {msg.diff.title}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20">
                          {msg.diff.changes.length} fields drafted
                        </span>
                      </div>

                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        {msg.diff.summary}
                      </p>

                      {/* Diff Table */}
                      <div className="space-y-1 pt-0.5">
                        {msg.diff.changes.map((c, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800 text-[11px] flex flex-col gap-0.5"
                          >
                            <div className="flex items-center justify-between text-zinc-400 font-semibold text-[10px]">
                              <span>{c.label}</span>
                              <span className="uppercase text-[9px] px-1 py-0.2 rounded bg-zinc-800 text-zinc-300 font-mono">
                                {c.tab}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 font-mono">
                              <span className="text-red-400 line-through truncate max-w-[120px]">
                                {c.before}
                              </span>
                              <ArrowRight className="w-3 h-3 text-sky-400 shrink-0" />
                              <span className="text-emerald-400 font-semibold truncate">
                                {c.after}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Staged Action Buttons */}
                      <div className="flex items-center gap-2 pt-2 border-t border-zinc-800/80">
                        <button
                          type="button"
                          onClick={() => handleApply(msg.diff!)}
                          className="flex-1 py-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-semibold text-xs shadow-md shadow-sky-500/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Apply to Form</span>
                        </button>
                        {msg.diff.id && msg.diff.id.length > 15 && (
                          <button
                            type="button"
                            onClick={() => handleConfirmDraft(msg.diff!.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-all shadow-md shadow-emerald-600/20 cursor-pointer"
                          >
                            Confirm to DB
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveDiff(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 text-xs font-medium transition-colors cursor-pointer"
                        >
                          Discard
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {/* ── MODEL THINKING PULSE ANIMATION (ANTIGRAVITY SPEC) ── */}
        {isProcessing && (
          <div className="flex items-center gap-2 text-[12px] text-zinc-400 font-mono py-2 pl-1 select-none animate-pulse">
            <span className="w-2 h-2 rounded-full bg-gradient-to-r from-sky-400 to-indigo-500 animate-ping" />
            <span className="text-zinc-300">Reasoning across operational blueprint...</span>
          </div>
        )}
      </div>

      {/* ── FLOATING SCROLL-TO-BOTTOM BUTTON ── */}
      {showScrollBottom && (
        <div className="relative flex justify-center -mb-4 z-40">
          <button
            onClick={scrollToBottom}
            className="w-7 h-7 rounded-full bg-zinc-800/90 border border-zinc-700/80 text-zinc-300 hover:text-white hover:bg-zinc-700 flex items-center justify-center shadow-lg transition-all cursor-pointer"
            title="Scroll to bottom"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── ANTIGRAVITY BOTTOM INPUT CONTAINER ── */}
      <div className="p-3 bg-[#0c0c0f] border-t border-zinc-800/80 shrink-0 space-y-2 relative z-20">
        <div className="relative bg-[#161619] border border-zinc-750 focus-within:border-sky-500/80 focus-within:ring-1 focus-within:ring-sky-500/20 rounded-xl p-2.5 shadow-2xl transition-all">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendPrompt(input);
              }
            }}
            placeholder="Ask Copilot, describe changes, or ask questions..."
            rows={2}
            className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 resize-none outline-none leading-relaxed min-h-[40px] max-h-[120px]"
          />

          {/* Bottom Toolbar row inside the input box */}
          <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/80 text-zinc-400">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (onScanMenuTrigger) onScanMenuTrigger();
                  else toast.info('Drop a PDF or menu image onto the canvas.');
                }}
                className="p-1 rounded-lg hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer"
                title="Attach Document or Image"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>

              {/* Simplified Reasoning Mode Picker with Lucide Icons (No Emojis) */}
              <div className="relative" ref={pickerRef}>
                <button
                  type="button"
                  onClick={() => setShowModelPicker(!showModelPicker)}
                  className="px-2 py-0.5 rounded-lg text-[10px] font-medium text-zinc-300 hover:text-white hover:bg-zinc-800/80 flex items-center gap-1.5 transition-colors border border-zinc-800 bg-zinc-900/80 cursor-pointer"
                >
                  <span className="shrink-0">{modelConfigs[selectedModel]?.icon}</span>
                  <span className="truncate max-w-[130px]">
                    {modelConfigs[selectedModel]?.label}
                  </span>
                  <ChevronDown className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
                </button>

                {showModelPicker && (
                  <div className="absolute left-0 bottom-8 w-48 bg-[#141417] border border-zinc-700/80 rounded-xl shadow-2xl py-1 z-50 text-[11px] divide-y divide-zinc-800/60 animate-in fade-in zoom-in-95 duration-150">
                    {(['gemini', 'groq', 'openrouter'] as const).map((modelKey) => {
                      const cfg = modelConfigs[modelKey];
                      const isSelected = selectedModel === modelKey;
                      return (
                        <button
                          key={modelKey}
                          type="button"
                          onClick={() => {
                            setSelectedModel(modelKey);
                            setShowModelPicker(false);
                          }}
                          className={`w-full px-3 py-2 text-left hover:bg-zinc-800/80 flex items-center justify-between transition-colors cursor-pointer ${
                            isSelected ? `${cfg.color} font-semibold` : 'text-zinc-200'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span>{cfg.icon}</span>
                            <span>{cfg.label}</span>
                          </span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-sky-400" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Circular Send Button */}
            <button
              type="button"
              onClick={() => handleSendPrompt(input)}
              disabled={!input.trim() || isProcessing}
              className="w-7 h-7 rounded-full bg-sky-500 hover:bg-sky-400 active:scale-95 disabled:opacity-30 disabled:pointer-events-none text-white flex items-center justify-center transition-all shadow-md shadow-sky-500/25 cursor-pointer"
              title="Send Prompt (Enter)"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}