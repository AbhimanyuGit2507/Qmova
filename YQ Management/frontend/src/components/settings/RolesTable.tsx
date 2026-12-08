import React from 'react';
import { Check, X, Minus, ShieldCheck } from 'lucide-react';
import { Badge, SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';

type Permission = true | false | 'partial';

interface FeatureRow {
  category: string;
  features: {
    label: string;
    description?: string;
    owner: Permission;
    admin: Permission;
    manager: Permission;
    staff: Permission;
  }[];
}

const FEATURE_MATRIX: FeatureRow[] = [
  {
    category: 'Billing & Ownership',
    features: [
      { label: 'View billing & invoices', owner: true, admin: true, manager: false, staff: false },
      { label: 'Manage subscription', owner: true, admin: true, manager: false, staff: false },
      { label: 'Transfer ownership', owner: true, admin: false, manager: false, staff: false },
      { label: 'Delete business account', owner: true, admin: false, manager: false, staff: false },
    ],
  },
  {
    category: 'Team & Specialists',
    features: [
      { label: 'View unified team members', owner: true, admin: true, manager: true, staff: false },
      { label: 'Invite Admin members', description: 'Invite team leads as Admin', owner: true, admin: true, manager: false, staff: false },
      { label: 'Invite Front Desk & Staff Specialists', description: 'Managers can add on-ground specialists', owner: true, admin: true, manager: 'partial', staff: false },
      { label: 'Remove team members', owner: true, admin: true, manager: 'partial', staff: false },
      { label: 'Change member roles', owner: true, admin: true, manager: false, staff: false },
      { label: 'Configure desk templates for staff', owner: true, admin: true, manager: false, staff: false },
    ],
  },
  {
    category: 'My Desk & Station Kiosks',
    features: [
      { label: 'Access My Desk workspace (/dashboard/my-desk)', owner: true, admin: true, manager: true, staff: true },
      { label: 'Dedicated Tablet Kiosk station (/staff-desk/[token])', owner: true, admin: true, manager: true, staff: true },
      { label: 'Design Staff View templates (Staff View Builder)', owner: true, admin: true, manager: false, staff: false },
      { label: 'Fulfill queue visits & add clinical notes', owner: true, admin: true, manager: true, staff: true },
    ],
  },
  {
    category: 'Service Desk & Reception',
    features: [
      { label: 'Operate Service Desk (/dashboard/service-desk)', owner: true, admin: true, manager: true, staff: false },
      { label: 'Scan visitor boarding passes (QR Scanner)', owner: true, admin: true, manager: true, staff: 'partial' },
      { label: 'Walk-in triage & client check-in', owner: true, admin: true, manager: true, staff: false },
      { label: 'Manage live customer queues', owner: true, admin: true, manager: true, staff: 'partial' },
    ],
  },
  {
    category: 'Appointments & Calendars',
    features: [
      { label: 'View all appointments', owner: true, admin: true, manager: true, staff: 'partial' },
      { label: 'Create / reschedule appointments', owner: true, admin: true, manager: true, staff: 'partial' },
      { label: 'Cancel appointments', owner: true, admin: true, manager: true, staff: 'partial' },
    ],
  },
  {
    category: 'Analytics & Reports',
    features: [
      { label: 'View operational analytics', owner: true, admin: true, manager: true, staff: false },
      { label: 'Export reports', owner: true, admin: true, manager: true, staff: false },
      { label: 'View revenue analytics', owner: true, admin: true, manager: false, staff: false },
    ],
  },
  {
    category: 'Settings & Integrations',
    features: [
      { label: 'View workspace settings', owner: true, admin: true, manager: 'partial', staff: false },
      { label: 'Manage locations & operating hours', owner: true, admin: true, manager: false, staff: false },
      { label: 'Manage services & pricing', owner: true, admin: true, manager: false, staff: false },
      { label: 'WhatsApp & communication integrations', owner: true, admin: true, manager: false, staff: false },
    ],
  },
];

const COLUMNS = [
  { key: 'owner', label: 'Owner', tone: 'warning' as const, summary: 'Workspace creator, billing & root ownership' },
  { key: 'admin', label: 'Admin', tone: 'info' as const, summary: 'Locations, services, templates & operations lead' },
  { key: 'manager', label: 'Manager', tone: 'neutral' as const, summary: 'Service Desk, live triage & QR boarding pass scanner' },
  { key: 'staff', label: 'Staff Specialist', tone: 'success' as const, summary: 'My Desk, station kiosk tablet & service fulfillment' },
];

function PermIcon({ value }: { value: Permission }) {
  if (value === true) return <Check className="size-4 text-success" strokeWidth={2} />;
  if (value === false) return <X className="size-4 text-outline/40" strokeWidth={1.75} />;
  return (
    <span title="Limited — depends on assigned scope">
      <Minus className="size-4 text-warning" strokeWidth={2} />
    </span>
  );
}

export function RolesTable() {
  return (
    <SectionCard>
      <SectionCardHeader
        icon={<ShieldCheck strokeWidth={1.75} />}
        title="Roles & Permissions"
        description="Default capability matrix across workspace roles."
        actions={
          <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <Check className="size-3.5 text-success" /> Full access
            </span>
            <span className="inline-flex items-center gap-1">
              <Minus className="size-3.5 text-warning" /> Assigned scope
            </span>
            <span className="inline-flex items-center gap-1">
              <X className="size-3.5 text-outline/60" /> No access
            </span>
          </div>
        }
      />

      <SectionCardBody className="space-y-5">
        {/* Role cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {COLUMNS.map((col) => (
            <div
              key={col.key}
              className="rounded-xl border border-border bg-surface-container-low/50 p-3.5 space-y-1.5"
            >
              <Badge tone={col.tone} size="sm">
                {col.label}
              </Badge>
              <p className="text-xs leading-snug text-on-surface-variant">{col.summary}</p>
            </div>
          ))}
        </div>

        {/* Permission matrix */}
        <div className="overflow-hidden rounded-xl border border-border">
          {FEATURE_MATRIX.map((section) => (
            <div key={section.category}>
              <div className="border-y border-border first:border-t-0 bg-surface-container-low/80 px-4 py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-outline">
                  {section.category}
                </span>
              </div>

              <div className="divide-y divide-border">
                {section.features.map((f) => (
                  <div
                    key={f.label}
                    className="grid grid-cols-2 items-center bg-card px-4 py-3 transition-colors hover:bg-surface-container-low/40 md:grid-cols-4"
                  >
                    <div className="col-span-2 mb-2 pr-2 md:col-span-1 md:mb-0">
                      <p className="text-xs font-medium text-on-surface">{f.label}</p>
                      {f.description && (
                        <p className="mt-0.5 text-[11px] text-on-surface-variant">
                          {f.description}
                        </p>
                      )}
                    </div>
                    <div className="col-span-2 flex items-center justify-around md:col-span-3">
                      <div className="flex w-16 flex-col items-center gap-0.5">
                        <span className="text-[10px] font-medium text-outline md:hidden">Owner</span>
                        <PermIcon value={f.owner} />
                      </div>
                      <div className="flex w-16 flex-col items-center gap-0.5">
                        <span className="text-[10px] font-medium text-outline md:hidden">Admin</span>
                        <PermIcon value={f.admin} />
                      </div>
                      <div className="flex w-16 flex-col items-center gap-0.5">
                        <span className="text-[10px] font-medium text-outline md:hidden">Manager</span>
                        <PermIcon value={f.manager} />
                      </div>
                      <div className="flex w-16 flex-col items-center gap-0.5">
                        <span className="text-[10px] font-medium text-outline md:hidden">Staff</span>
                        <PermIcon value={f.staff} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </SectionCardBody>
    </SectionCard>
  );
}
