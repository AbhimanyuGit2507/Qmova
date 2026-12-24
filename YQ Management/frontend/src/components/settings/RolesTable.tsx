import React from 'react';
import { Check, Minus, ShieldCheck } from 'lucide-react';
import { ROLE_DEFAULT_ACCESS, TEAM_ACTIONS, TEAM_PAGES, TEAM_ROLE_LABELS } from '@yq/shared';
import { SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';

const ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'];

// Built from the same lists that new team members get, so it can't drift from what really happens.
const starts = (role: string, id: string) =>
  role === 'OWNER' || role === 'ADMIN' || Boolean(ROLE_DEFAULT_ACCESS[role]?.includes(id));

const GROUPS: { title: string; rows: { id: string; label: string; allowed: (role: string) => boolean }[] }[] = [
  {
    title: 'Pages they can open',
    rows: TEAM_PAGES.map((p) => ({ id: p.id, label: p.label, allowed: (role) => starts(role, p.id) })),
  },
  {
    title: 'What they can do',
    rows: TEAM_ACTIONS.map((a) => ({ id: a.id, label: a.label, allowed: (role) => starts(role, a.id) })),
  },
  {
    title: 'Running the business',
    rows: [
      { id: 'settings', label: 'Change settings, team and billing', allowed: (role) => starts(role, '') },
      { id: 'transfer', label: 'Hand the business to a new owner', allowed: (role) => role === 'OWNER' },
    ],
  },
];

export function RolesTable() {
  return (
    <SectionCard>
      <SectionCardHeader
        icon={<ShieldCheck strokeWidth={1.75} />}
        title="What each role starts with"
        description="You can add or remove any of these for one person: Team, then Access. When you invite someone for the front desk, “Take payments” is ticked for you to confirm."
      />
      <SectionCardBody>
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="text-on-surface-variant">
              <th scope="col" className="w-2/5 pb-2 text-left font-medium">
                <span className="sr-only">Access</span>
              </th>
              {ROLES.map((role) => (
                <th key={role} scope="col" className="pb-2 text-center text-xs font-medium sm:text-sm">
                  {TEAM_ROLE_LABELS[role]}
                </th>
              ))}
            </tr>
          </thead>
          {GROUPS.map((group) => (
            <tbody key={group.title}>
              <tr>
                <th
                  scope="colgroup"
                  colSpan={5}
                  className="border-b border-border pb-1.5 pt-5 text-left font-semibold text-on-surface"
                >
                  {group.title}
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <th scope="row" className="py-2.5 pr-2 text-left font-normal text-on-surface">
                    {row.label}
                  </th>
                  {ROLES.map((role) => (
                    <td key={role} className="py-2.5 text-center">
                      {row.allowed(role) ? (
                        <Check className="mx-auto size-4 text-success" aria-label="Yes" />
                      ) : (
                        <Minus className="mx-auto size-4 text-outline" aria-label="No" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </SectionCardBody>
    </SectionCard>
  );
}
