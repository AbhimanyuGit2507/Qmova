/** Tool declarations for the Unified Settings KB & Live Records Copilot tools. */
export function getSettingsAndRecordsToolDeclarations(): any[] {
  return [
    {
      name: 'search_settings_kb',
      description:
        'Search the complete Qmova Settings & Sub-Settings Knowledge Base (branch rules, hours, quiet hours, TV privacy/voice/theme, chatbot, email, tax/invoice, Google reviews, branding, OTP, secret guardrails). Always call this first when the user asks to inspect or change any setting.',
      parameters: {
        type: 'OBJECT',
        properties: {
          query: {
            type: 'STRING',
            description: 'Natural-language setting query',
          },
          scope: {
            type: 'STRING',
            enum: ['tenant', 'location', 'emailSettings'],
          },
          limit: { type: 'NUMBER' },
        },
        required: ['query'],
      },
    },
    {
      name: 'get_settings_values',
      description:
        'Read the current live values for one or more setting keys returned by search_settings_kb (never returns secrets/tokens).',
      parameters: {
        type: 'OBJECT',
        properties: {
          keys: {
            type: 'ARRAY',
            items: { type: 'STRING' },
            description: 'Exact registry setting keys',
          },
          locationId: {
            type: 'STRING',
            description:
              'Optional branch/location ID for branch-scoped settings',
          },
        },
        required: ['keys'],
      },
    },
    {
      name: 'stage_settings_patch',
      description:
        'Stage 1 to 20 setting changes across workspace, branch, TV/voice, messaging, chatbot, Google reviews, email, or tax in ONE atomic reversible draft batch with full undo.',
      parameters: {
        type: 'OBJECT',
        properties: {
          changes: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                key: {
                  type: 'STRING',
                  description: 'Exact setting key from search_settings_kb',
                },
                locationId: { type: 'STRING' },
                value: {
                  type: 'STRING',
                  description:
                    'New value (boolean/number/enum/time/color/email/string serialized or native)',
                },
                reason: { type: 'STRING' },
              },
              required: ['key', 'value'],
            },
          },
          changeSummary: {
            type: 'STRING',
            description: 'Plain English summary of what will change',
          },
        },
        required: ['changes', 'changeSummary'],
      },
    },
    {
      name: 'query_live_queue',
      description:
        'See who is waiting, called or being helped right now. "totals" counts everyone; the list may be shorter.',
      parameters: {
        type: 'OBJECT',
        properties: {
          locationId: { type: 'STRING' },
          status: {
            type: 'STRING',
            enum: ['WAITING', 'CALLED', 'IN_SERVICE', 'ALL'],
          },
          limit: { type: 'NUMBER' },
        },
      },
    },
    {
      name: 'query_appointments',
      description:
        'Query today’s or upcoming scheduled appointments and statuses.',
      parameters: {
        type: 'OBJECT',
        properties: {
          dateFrom: { type: 'STRING', description: 'ISO start date' },
          dateTo: { type: 'STRING', description: 'ISO end date' },
          locationId: { type: 'STRING' },
          status: { type: 'STRING' },
          limit: { type: 'NUMBER' },
        },
      },
    },
    {
      name: 'query_payments_and_invoices',
      description:
        'Check recent customer invoices and totals grouped by status (PAID, DRAFT, etc.).',
      parameters: {
        type: 'OBJECT',
        properties: {
          dateFrom: { type: 'STRING' },
          dateTo: { type: 'STRING' },
          status: { type: 'STRING' },
          limit: { type: 'NUMBER' },
        },
      },
    },
    {
      name: 'query_team_and_staff',
      description:
        'Inspect workspace team members, roles, active/suspended status, branch scope, and assigned services.',
      parameters: {
        type: 'OBJECT',
        properties: {
          locationId: { type: 'STRING' },
          role: {
            type: 'STRING',
            enum: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'],
          },
          status: { type: 'STRING', enum: ['ACTIVE', 'SUSPENDED'] },
        },
      },
    },
    {
      name: 'query_queues_and_slas',
      description:
        'List waiting lines (queues), capacity, pause status, token prefixes, and SLA policies.',
      parameters: {
        type: 'OBJECT',
        properties: {
          locationId: { type: 'STRING' },
        },
      },
    },
    {
      name: 'query_delivery_logs',
      description:
        'Check recent WhatsApp, email, and push notification delivery logs and failures.',
      parameters: {
        type: 'OBJECT',
        properties: {
          channel: {
            type: 'STRING',
            enum: ['WEB_PUSH', 'EMAIL', 'WHATSAPP_META', 'WHATSAPP_EVO'],
          },
          status: {
            type: 'STRING',
            enum: ['QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED'],
          },
          limit: { type: 'NUMBER' },
        },
      },
    },
    {
      name: 'query_audit_logs',
      description: 'Check recent workspace changes and audit log entries.',
      parameters: {
        type: 'OBJECT',
        properties: {
          entityType: { type: 'STRING' },
          limit: { type: 'NUMBER' },
        },
      },
    },
    {
      name: 'list_copilot_drafts',
      description:
        'List recent pending, applied, undone, or rejected Copilot draft batches.',
      parameters: {
        type: 'OBJECT',
        properties: {
          status: {
            type: 'STRING',
            enum: ['PENDING', 'APPLIED', 'UNDONE', 'REJECTED', 'ALL'],
          },
          limit: { type: 'NUMBER' },
        },
      },
    },
  ];
}
