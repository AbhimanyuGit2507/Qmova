import * as React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowUpRight,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  LayoutDashboard,
  Link2,
  Mail,
  MessageCircle,
  PartyPopper,
  Send,
  Tv,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Button, Input, Notice, Skeleton } from '@/components/ui';
import { getTenantUrl } from '@/lib/utils';
import { useSampleCustomers } from '@/hooks/useSampleCustomers';
import { AiSetupCard } from './AiSetupCard';

interface Props {
  subdomain?: string;
  tenantId?: string;
  industryKey?: string;
  businessName: string;
  offeringName: string;
  walkIn: boolean;
  serviceId: string;
  aiDismissed: boolean;
  onDismissAi: () => void;
  finishing: boolean;
  finishError?: string;
  onBack: () => void;
  /** Leaves sign-up for the dashboard, or for the given screen. */
  onFinish: (path?: string) => void;
}

/**
 * Step 5: Live booking link + QR poster, inline teammate invitations
 * (email & shareable link/code), fixed optional AI stage drafter, and launch kit.
 */
export function StepShare({
  subdomain,
  tenantId,
  industryKey,
  businessName,
  offeringName,
  walkIn,
  serviceId,
  aiDismissed,
  onDismissAi,
  finishing,
  finishError,
  onBack,
  onFinish,
}: Props) {
  const link = subdomain ? getTenantUrl(subdomain, '/booking') : '';
  const tvLink = tenantId ? `/tv/${tenantId}` : '/dashboard/display-picker';
  const { samples, canAdd, add } = useSampleCustomers();
  const [copied, setCopied] = React.useState(false);
  const qrRef = React.useRef<HTMLDivElement>(null);

  // Team invite state
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [inviteRole, setInviteRole] = React.useState<'MANAGER' | 'STAFF'>('STAFF');
  const [takesPayments, setTakesPayments] = React.useState(true);
  const [sendingInvite, setSendingInvite] = React.useState(false);
  const [sentInvites, setSentInvites] = React.useState<string[]>([]);
  const [joinCode, setJoinCode] = React.useState<string | null>(null);
  const [generatingCode, setGeneratingCode] = React.useState(false);
  const [copiedInvite, setCopiedInvite] = React.useState(false);

  const inviteUrl =
    joinCode && typeof window !== 'undefined' ? `${window.location.origin}/join?code=${joinCode}` : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy. Select the link and copy it by hand.');
    }
  };

  const downloadQr = () => {
    const svg = qrRef.current?.querySelector('svg');
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${subdomain || 'booking'}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendEmailInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inviteEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      toast.error('Enter a valid email address.');
      return;
    }
    setSendingInvite(true);
    try {
      await fetchApi('/invitations/send-email', {
        method: 'POST',
        body: JSON.stringify({ email: clean, role: inviteRole, takesPayments: inviteRole === 'MANAGER' && takesPayments }),
      });
      setSentInvites((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      setInviteEmail('');
      toast.success(`Invite sent to ${clean}`);
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Could not send invite email. Try copying a join link instead.');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleGenerateJoinCode = async () => {
    setGeneratingCode(true);
    try {
      const res: AnyFixMe = await fetchApi('/invitations/join-code', {
        method: 'POST',
        body: JSON.stringify({ role: inviteRole }),
      });
      const code = res?.invitation?.code;
      if (code) {
        setJoinCode(code);
        toast.success('Invite link ready to share.');
      }
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Could not generate invite link.');
    } finally {
      setGeneratingCode(false);
    }
  };

  const copyInviteLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast.error('Could not copy invite link.');
    }
  };

  const whatsappShareUrl = inviteUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `Join ${businessName || 'our team'} on Qmova using code ${joinCode}: ${inviteUrl}`,
      )}`
    : '';

  const launchActions = [
    {
      icon: LayoutDashboard,
      title: 'Open Service Desk',
      note: 'See and call your customers',
      href: '/dashboard/service-desk',
      ready: true,
    },
    {
      icon: UserCheck,
      title: 'Open My Desk',
      note: 'For one person and their own customers',
      href: '/dashboard/station',
      ready: true,
    },
    {
      icon: Tv,
      title: 'Open the waiting room screen',
      note: 'For a TV customers can see',
      href: tvLink,
      external: true,
      ready: true,
    },
    {
      icon: MessageCircle,
      title: 'Connect WhatsApp',
      note: 'Optional · Bookings and updates by chat',
      href: '/dashboard/settings/integrations?tab=whatsapp',
      ready: false,
    },
    {
      icon: CreditCard,
      title: 'Set up payments',
      note: 'Optional · Card and EFT payments',
      href: '/dashboard/settings/payments',
      ready: false,
    },
    {
      icon: Users,
      title: 'Set up your team',
      note: 'Optional · Who can see and do what',
      href: '/dashboard/settings/team',
      ready: false,
    },
  ];

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-col gap-1.5">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
          <PartyPopper className="size-3.5" aria-hidden /> Live on your 14-day free trial
        </span>
        <h1
          className="mt-1 text-3xl sm:text-[38px] leading-[1.08] tracking-[-0.02em] text-[#0E1733]"
          style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
        >
          {businessName || 'Your workspace'} is ready
        </h1>
        <p className="text-[14.5px] text-[#45506E]">
          Customers can already book {offeringName ? `"${offeringName}"` : 'with you'}
          {walkIn ? ' or scan in for a walk-in ticket' : ''} below.
        </p>
      </header>

      {/* Booking link + QR */}
      <div className="grid grid-cols-1 gap-5 rounded-2xl border border-[#D5DCEC] bg-[#F6F8FC]/60 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div
          ref={qrRef}
          className="mx-auto flex size-40 items-center justify-center rounded-2xl border border-[#D5DCEC] bg-white p-2.5 shadow-xs"
        >
          {link ? (
            <QRCodeSVG value={link} size={136} level="M" role="img" aria-label={`QR code for ${link}`} />
          ) : (
            <Skeleton className="size-32" />
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="onb-booking-link" className="text-[13px] font-semibold text-[#0E1733]">
              Your live booking link
            </label>
            {link ? (
              <Input
                id="onb-booking-link"
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
                className="bg-white font-mono text-[13px]"
              />
            ) : (
              <Skeleton className="h-10" />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={copy}
              disabled={!link}
              className="rounded-full bg-[#090E20] text-white hover:bg-[#14204A]"
            >
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
            <Button type="button" variant="outline" onClick={downloadQr} disabled={!link} className="rounded-full bg-white">
              <Download className="size-4" aria-hidden /> Download QR
            </Button>
            {link && (
              <Button
                type="button"
                variant="ghost"
                render={<a href={link} target="_blank" rel="noreferrer" />}
                nativeButton={false}
              >
                <ExternalLink className="size-4" aria-hidden /> Preview
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Invite teammates inline */}
      <section
        aria-labelledby="invite-team-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#D5DCEC] bg-white p-5"
      >
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F8FC] text-[#0E1733]">
            <UserPlus className="size-4" aria-hidden />
          </span>
          <div>
            <h2 id="invite-team-heading" className="text-[15px] font-semibold text-[#0E1733]">
              Invite your team <span className="ml-1 text-xs font-normal text-[#5F6B8C]">Optional</span>
            </h2>
            <p className="text-[13px] text-[#45506E]">
              Send an email invite or share a quick join link via WhatsApp or text.
            </p>
          </div>
        </div>

        <form onSubmit={sendEmailInvite} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5F6B8C]" aria-hidden />
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              className="pl-9"
              aria-label="Teammate email"
            />
          </div>
          <select
            value={inviteRole}
            onChange={(e) => {
              setInviteRole(e.target.value as 'MANAGER' | 'STAFF');
              setJoinCode(''); // A link gives the role it was made for.
            }}
            aria-label="Role"
            className="h-10 rounded-lg border border-[#D5DCEC] bg-white px-3 text-sm font-medium text-[#0E1733] focus:border-[#FFC629] focus:outline-none"
          >
            <option value="STAFF">Staff</option>
            <option value="MANAGER">Front desk</option>
          </select>
          <Button type="submit" variant="outline" loading={sendingInvite} className="rounded-full">
            <Send className="size-3.5" aria-hidden /> Send
          </Button>
          {inviteRole === 'MANAGER' && (
            <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-[#0E1733] sm:col-span-3">
              <input
                type="checkbox"
                checked={takesPayments}
                onChange={(e) => setTakesPayments(e.target.checked)}
                className="size-4"
              />
              They can take payments from customers
            </label>
          )}
        </form>

        {sentInvites.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {sentInvites.map((email) => (
              <span
                key={email}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
              >
                <Check className="size-3" aria-hidden /> {email}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[#E9EEF9] pt-3.5">
          {!joinCode ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={generatingCode}
              onClick={handleGenerateJoinCode}
              className="text-[#0E1733]"
            >
              <Link2 className="size-4" aria-hidden /> Generate shareable invite link
            </Button>
          ) : (
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
              <Input readOnly value={inviteUrl} className="flex-1 bg-[#F6F8FC] font-mono text-xs" />
              <div className="flex gap-2 shrink-0">
                <Button type="button" size="sm" variant="outline" onClick={copyInviteLink} className="rounded-full">
                  {copiedInvite ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copiedInvite ? 'Copied' : 'Copy'}
                </Button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                >
                  <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Fixed AI stage drafter */}
      {!aiDismissed && (
        <AiSetupCard
          serviceId={serviceId}
          offeringName={offeringName}
          industryKey={industryKey}
          onDismiss={onDismissAi}
        />
      )}

      {/* Launch kit */}
      <section aria-labelledby="launch-kit-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="launch-kit-heading" className="text-[14px] font-semibold text-[#0E1733]">
            What next?
          </h2>
          <button
            type="button"
            disabled={finishing}
            onClick={() => onFinish('/dashboard/setup-guide')}
            className="min-h-11 cursor-pointer text-xs font-semibold text-[#8A5700] hover:underline disabled:opacity-60"
          >
            Full checklist
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {launchActions.map((item) => {
            const inner = (
              <div className="group flex h-full items-center justify-between gap-3 rounded-xl border border-[#D5DCEC] bg-white p-3.5 transition-all hover:border-[#FFC629]">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                      item.ready ? 'bg-[#090E20] text-[#FFC629]' : 'bg-[#F6F8FC] text-[#45506E]'
                    }`}
                  >
                    <item.icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[#0E1733]">{item.title}</p>
                    <p className="truncate text-xs text-[#5F6B8C]">{item.note}</p>
                  </div>
                </div>
                <ArrowUpRight
                  className="size-4 shrink-0 text-[#5F6B8C] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0E1733]"
                  aria-hidden
                />
              </div>
            );
            return item.external ? (
              <a key={item.title} href={item.href} target="_blank" rel="noreferrer" className="block">
                {inner}
              </a>
            ) : (
              <button
                key={item.title}
                type="button"
                disabled={finishing}
                onClick={() => onFinish(item.href)}
                className="block cursor-pointer text-left disabled:opacity-60"
              >
                {inner}
              </button>
            );
          })}
        </div>
      </section>

      {(canAdd || Boolean(samples)) && (
        <section className="flex flex-col gap-3 rounded-2xl border border-[#D5DCEC] bg-[#F6F8FC]/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[#0E1733]">
              {samples ? 'Sample customers added' : 'See your queue working'}
            </h2>
            <p className="text-[13px] text-[#45506E]">
              {samples
                ? 'They are waiting on your Service Desk, marked “Sample”. Remove them there with one tap.'
                : 'Add a few made-up people to your Service Desk. They get no messages and you can remove them any time.'}
            </p>
          </div>
          {canAdd && (
            <Button type="button" variant="outline" loading={add.isPending} onClick={() => add.mutate()} className="shrink-0 rounded-full bg-white">
              Try it with sample customers
            </Button>
          )}
        </section>
      )}

      {finishError && (
        <Notice tone="danger" title="Could not finish">
          {finishError}
        </Notice>
      )}

      <div className="mt-2 flex flex-col-reverse items-stretch gap-3 border-t border-[#E9EEF9] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="ghost" onClick={onBack} disabled={finishing} className="text-[#45506E]">
          Back
        </Button>
        <Button
          type="button"
          size="lg"
          loading={finishing}
          onClick={() => onFinish()}
          className="rounded-full bg-[#FFC629] px-8 font-semibold text-[#090E20] hover:bg-[#FFD65C] border-0 shadow-xs"
        >
          Go to my dashboard
        </Button>
      </div>
    </div>
  );
}
