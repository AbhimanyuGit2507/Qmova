export type CopilotScope = 'operations' | 'analytics' | 'onboarding' | 'journey';

export interface CopilotStarterPrompt {
  id: string;
  icon: 'sparkles' | 'sliders' | 'trending' | 'workflow' | 'clock' | 'credit-card' | 'users';
  title: string;
  description: string;
  prompt: string;
}

export interface CopilotRouteConfig {
  scope: CopilotScope;
  badge: string;
  heading: string;
  subtitle: string;
  activeEntity?: { type: string; id: string };
  starterPrompts: CopilotStarterPrompt[];
}

const BOOKINGS: CopilotRouteConfig = {
  scope: 'operations',
  badge: 'Bookings',
  heading: 'Bookings assistant',
  subtitle: 'Find a free time, or book, move and cancel for a customer. Nothing changes until you confirm.',
  starterPrompts: [
    {
      id: 'free-times',
      icon: 'clock',
      title: 'Find a free time',
      description: 'See what is still open for a service.',
      prompt: 'Which times are still free tomorrow? Ask me for which service.',
    },
    {
      id: 'new-booking',
      icon: 'sparkles',
      title: 'Book for a customer',
      description: 'You check the details before it is booked.',
      prompt: 'I want to make a booking for a customer. Ask me what you need to know.',
    },
    {
      id: 'move-booking',
      icon: 'workflow',
      title: 'Move or cancel a booking',
      description: 'Find it by name or day.',
      prompt: 'I want to move or cancel a booking. Show me the coming bookings first.',
    },
    {
      id: 'waiting-now',
      icon: 'users',
      title: 'Who is waiting now',
      description: 'How many people, and who waits longest.',
      prompt: 'Who is waiting right now, and who has waited the longest?',
    },
  ],
};

/** Derive backend-compatible Copilot scope, entity context, and starter prompts from the current route. */
export function getCopilotRouteConfig(
  pathname: string,
  query: Record<string, string | string[] | undefined> = {},
  role?: string,
): CopilotRouteConfig {
  // Staff can use it for bookings and for who is waiting, not for settings.
  if (role === 'STAFF' || pathname.startsWith('/dashboard/appointments')) return BOOKINGS;

  const idParam = typeof query.id === 'string' ? query.id : undefined;
  const locationIdParam = typeof query.locationId === 'string' ? query.locationId : undefined;

  if (pathname.startsWith('/dashboard/analytics')) {
    return {
      scope: 'analytics',
      badge: 'Analytics',
      heading: 'Analyze operational metrics',
      subtitle: 'Query KPIs, stage bottlenecks, wait times, and customer review themes.',
      starterPrompts: [
        {
          id: 'kpi-summary',
          icon: 'trending',
          title: 'Summarize recent KPIs',
          description: 'Review volume, completion rates, and average wait times.',
          prompt: 'Summarize our KPI performance, throughput, and wait times for the last 7 days.',
        },
        {
          id: 'bottlenecks',
          icon: 'clock',
          title: 'Find stage bottlenecks',
          description: 'Pinpoint which queues or workflow steps cause the longest delays.',
          prompt: 'Analyze stage latency across active queues and highlight our biggest wait bottlenecks.',
        },
        {
          id: 'review-themes',
          icon: 'users',
          title: 'Customer review insights',
          description: 'Extract recurring praise and complaints from feedback.',
          prompt: 'Search recent customer reviews and summarize key positive and negative themes.',
        },
        {
          id: 'sla-audit',
          icon: 'sliders',
          title: 'Who waits too long',
          description: 'Find services where people wait longer than they should.',
          prompt: 'Which services or branches have people waiting too long right now?',
        },
      ],
    };
  }

  if (pathname.startsWith('/dashboard/journeys') || pathname.startsWith('/dashboard/offerings/') || pathname.startsWith('/dashboard/services/')) {
    const entityType = pathname.startsWith('/dashboard/journeys') ? 'journey' : 'service';
    return {
      scope: 'journey',
      badge: 'Visit Flow',
      heading: 'Design visit flows',
      subtitle: 'Add stages, configure QR handoffs, or remove bottlenecks in multi-step flows.',
      activeEntity: idParam && idParam !== 'new' ? { type: entityType, id: idParam } : undefined,
      starterPrompts: [
        {
          id: 'add-stage',
          icon: 'workflow',
          title: 'Add a workflow stage',
          description: 'Insert a check-in, verification, or handover step.',
          prompt: 'Add a new verification stage to this customer journey flow.',
        },
        {
          id: 'audit-flow',
          icon: 'sliders',
          title: 'Audit current stages',
          description: 'Check triggers, desk routing, and customer clarity.',
          prompt: 'Audit all stages in this journey flow and recommend simplifications.',
        },
        {
          id: 'payment-step',
          icon: 'credit-card',
          title: 'Add upfront payment step',
          description: 'Collect payment before service execution begins.',
          prompt: 'Add a payment settlement stage before the main service stage.',
        },
        {
          id: 'speed-up',
          icon: 'clock',
          title: 'Reduce transition delays',
          description: 'Spot redundant steps that slow down visits.',
          prompt: 'How can we reduce customer wait times between stages in this flow?',
        },
      ],
    };
  }

  if (pathname.startsWith('/onboarding')) {
    return {
      scope: 'onboarding',
      badge: 'Setup',
      heading: 'Configure workspace',
      subtitle: 'Generate starter services, branches, and templates tailored to your business.',
      starterPrompts: [
        {
          id: 'match-template',
          icon: 'sparkles',
          title: 'Recommend industry setup',
          description: 'Auto-draft services and queues for your industry.',
          prompt: 'Suggest an ideal queue and service structure for our workspace.',
        },
        {
          id: 'check-readiness',
          icon: 'sliders',
          title: 'Check launch readiness',
          description: 'Verify branches, services, and notifications before going live.',
          prompt: 'Validate what setup items are still missing before launching to customers.',
        },
        {
          id: 'wa-templates',
          icon: 'users',
          title: 'Draft notification copy',
          description: 'Create friendly WhatsApp queue alert templates.',
          prompt: 'Draft clean WhatsApp notification templates for check-in, called, and completed visits.',
        },
        {
          id: 'hours-setup',
          icon: 'clock',
          title: 'Set branch schedule',
          description: 'Configure opening hours and booking lead times.',
          prompt: 'Help me configure standard Monday–Saturday operating hours and slot durations.',
        },
      ],
    };
  }

  return {
    scope: 'operations',
    badge: pathname.startsWith('/dashboard/settings') ? 'Configuration' : 'Operations',
    heading: 'Operations assistant',
    subtitle: 'Stage pricing updates, configure services, edit branch policies, or draft WhatsApp messages.',
    activeEntity:
      idParam && pathname.startsWith('/dashboard/settings/lines/')
        ? { type: 'queue', id: idParam }
        : locationIdParam && pathname.startsWith('/dashboard/settings/branch')
          ? { type: 'location', id: locationIdParam }
          : undefined,
    starterPrompts: [
      {
        id: 'list-offerings',
        icon: 'sliders',
        title: 'Review active services',
        description: 'Inspect durations, prices, and booking rules across services.',
        prompt: 'Inspect our active services and summarize their prices, durations, and statuses.',
      },
      {
        id: 'bulk-pricing',
        icon: 'credit-card',
        title: 'Stage a price update',
        description: 'Preview changes safely as a draft before applying.',
        prompt: 'Explain how I can safely update prices across services using a reviewable draft.',
      },
      {
        id: 'branch-hours',
        icon: 'clock',
        title: 'Inspect branch configuration',
        description: 'Check timezone, capacity rules, and location details.',
        prompt: 'Show the current branch configuration and highlight anything incomplete.',
      },
      {
        id: 'wa-copy',
        icon: 'sparkles',
        title: 'Improve WhatsApp alerts',
        description: 'Audit automated message clarity and placeholders.',
        prompt: 'Review our WhatsApp notification templates and suggest clearer wording.',
      },
    ],
  };
}

