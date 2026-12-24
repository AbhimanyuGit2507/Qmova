/** What the WhatsApp assistant can do, as set in Settings, WhatsApp. */
export interface ChatbotConfig {
  botName?: string;
  agentName?: string;
  fallbackAgentId?: string;
  fallbackAgentType?: 'USER' | 'STAFF' | 'DEFAULT';
  fallbackAgentRole?: string;
  welcomeMessage?: string;
  booking?: {
    enabled?: boolean;
    mode?: 'BOTH' | 'WALKIN_ONLY' | 'APPOINTMENT_ONLY';
    requireName?: boolean;
    offerMenuAddons?: boolean;
  };
  payments?: {
    enabled?: boolean;
    mode?: 'BOTH' | 'STRIPE_ONLY' | 'COUNTER_ONLY';
  };
  quickReplies?: Partial<Record<ChatAction, boolean>>;
  /** Read whole sentences with the AI service instead of numbers only. */
  useAi?: boolean;
  sessionTimeoutMinutes?: number;
  humanHandoverHours?: number;
}

export type ChatAction = 'status' | 'booking' | 'checkin' | 'pay' | 'cancel' | 'human';

export const DEFAULT_CHAT_WELCOME = 'Hi! How can we help you?';

const LABELS: Record<ChatAction, string> = {
  status: 'My ticket or booking',
  booking: 'Join the line or book a time',
  checkin: "I'm here for my booking",
  pay: 'What I still have to pay',
  cancel: 'Cancel a ticket or booking',
  human: 'Talk to a person',
};

/** The menu a customer sees, in order. The preview in Settings shows the same one. */
export function chatMenu(config: ChatbotConfig | null | undefined): { action: ChatAction; label: string }[] {
  return (Object.keys(LABELS) as ChatAction[])
    .filter((a) => config?.quickReplies?.[a] !== false)
    .filter((a) => a !== 'booking' || config?.booking?.enabled !== false)
    .map((action) => ({
      action,
      label:
        action !== 'booking' || (config?.booking?.mode ?? 'BOTH') === 'BOTH'
          ? LABELS[action]
          : config?.booking?.mode === 'WALKIN_ONLY'
            ? 'Join the line'
            : 'Book a time',
    }));
}

export function chatGreeting(config: ChatbotConfig | null | undefined, businessName: string): string {
  const menu = chatMenu(config).map((m, i) => `${i + 1}. ${m.label}`);
  return [
    `*${config?.botName?.trim() || businessName}*`,
    config?.welcomeMessage?.trim() || DEFAULT_CHAT_WELCOME,
    '',
    ...menu,
    '',
    'Reply with a number.',
  ].join('\n');
}
