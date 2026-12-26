import { useState } from 'react';
import type { GetServerSideProps } from 'next';
import { Inbox, Info } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Field,
  Input,
  Notice,
  Select,
  SelectItem,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui';

/** Component gallery for checking the design system. Not served in production. */
export const getServerSideProps: GetServerSideProps = async () =>
  process.env.NODE_ENV === 'production' ? { notFound: true } : { props: {} };

const STATUSES = [
  'SCHEDULED', 'CHECKED_IN', 'WAITING', 'CALLED', 'PENDING_PAYMENT', 'IN_SERVICE',
  'COMPLETED', 'CANCELLED', 'MISSED', 'NO_SHOW', 'PENDING_APPROVAL',
];

export default function UiGallery() {
  const [dark, setDark] = useState(false);
  const [service, setService] = useState<string | null>(null);

  const toggle = () => {
    document.documentElement.classList.toggle('dark', !dark);
    setDark(!dark);
  };

  return (
    <main className="min-h-screen bg-canvas px-6 py-10 text-on-surface">
      <div className="mx-auto flex max-w-4xl flex-col gap-10">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-headline-lg font-bold">Design system</h1>
            <p className="text-body-md text-on-surface-variant">Tokens and components, light and dark.</p>
          </div>
          <Button variant="outline" onClick={toggle}>{dark ? 'Light mode' : 'Dark mode'}</Button>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="text-label-caps uppercase text-on-surface-variant">Type scale</h2>
          <p className="text-headline-lg">Headline large</p>
          <p className="text-headline-md">Headline medium</p>
          <p className="text-headline-sm">Headline small</p>
          <p className="text-body-lg">Body large: the next customer is A014.</p>
          <p className="text-body-md">Body medium: average wait is 12 minutes.</p>
          <p className="text-body-sm text-on-surface-variant">Body small: updated just now.</p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-label-caps uppercase text-on-surface-variant">Buttons</h2>
          <div className="flex flex-wrap gap-3">
            <Button>Start</Button>
            <Button variant="call">Call next</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="success">Complete</Button>
            <Button variant="destructive">Cancel visit</Button>
            <Button variant="destructive-soft">No-show</Button>
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small</Button>
            <Button>Default</Button>
            <Button size="lg">Large (customer)</Button>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-label-caps uppercase text-on-surface-variant">Visit status</h2>
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((s) => <StatusBadge key={s} status={s} />)}
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="info" variant="solid">Solid</Badge>
            <Badge tone="success" variant="outline">Outline</Badge>
            <Badge tone="warning" size="sm">Small</Badge>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Form fields</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field label="Full name" hint="As it should appear on the ticket" required>
                <Input placeholder="Jane Smith" />
              </Field>
              <Field label="Phone" error="Enter a valid phone number">
                <Input defaultValue="0821" />
              </Field>
              <Field label="Service">
                <Select value={service} onValueChange={setService} placeholder="Choose a service">
                  <SelectItem value="consult">General consultation</SelectItem>
                  <SelectItem value="followup">Follow-up</SelectItem>
                </Select>
              </Field>
              <Field label="Notes">
                <Textarea placeholder="Anything we should know?" />
              </Field>
            </CardContent>
          </Card>
          <div className="flex flex-col gap-4">
            <Notice tone="info" icon={<Info />} title="You're 3rd in line">We&apos;ll message you when it&apos;s your turn.</Notice>
            <Notice tone="success" title="Payment received">Receipt sent by email.</Notice>
            <Notice tone="warning" title="Queue paused">New check-ins are on hold.</Notice>
            <Notice tone="danger" title="Couldn't save">Check your connection and try again.</Notice>
            <Card>
              <EmptyState
                icon={<Inbox />}
                title="No one is waiting"
                description="New check-ins will appear here."
                action={<Button size="sm">Add walk-in</Button>}
              />
            </Card>
            <Card className="flex flex-col gap-3 p-6">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-9 w-2/3" />
              <Skeleton className="h-9 w-full" />
            </Card>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-label-caps uppercase text-on-surface-variant">Surfaces (no dark: overrides)</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {['bg-surface', 'bg-surface-container-lowest', 'bg-surface-container-low', 'bg-surface-container', 'bg-surface-container-high', 'bg-card', 'bg-canvas', 'bg-surface-variant'].map((c) => (
              <div key={c} className={`${c} rounded-lg border border-border p-3 text-body-sm`}>{c}</div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
