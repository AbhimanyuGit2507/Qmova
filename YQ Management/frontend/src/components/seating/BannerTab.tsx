import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, Printer, TabletSmartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';
import { buildBrandTheme } from '@/lib/brand-theme';
import type { TabProps } from './SeatingEditor';
import { BANNER_CSS, printBanner } from './print';
import { bannerWords } from './banner-words';
import { HostLink } from './HostLink';
import { eventDay, wordsOf } from './types';
import { pictureUrl } from './SettingsTab';

export function BannerTab({ list, send, busy, host }: TabProps) {
  const w = wordsOf(list);
  const text = bannerWords(list);
  const visitors = w.ready ? 'customers' : w.people;
  const qr = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const theme = buildBrandTheme(list.color);
  const look = { color: theme.brandSolid, onColor: theme.brandFg, cover: list.coverUrl && pictureUrl(list.coverUrl) };
  const svg = () => qr.current?.querySelector('svg')?.outerHTML ?? '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(list.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Not copied. Select the address and copy it by hand.');
    }
  };
  const download = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([svg()], { type: 'image/svg+xml' }));
    link.download = `${list.title.replace(/[^\p{L}\p{N}]+/gu, '-')}-code.svg`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_1fr] lg:items-start">
      <div className="mx-auto w-full max-w-88 overflow-hidden rounded-xl border border-border shadow-md">
        <style>{BANNER_CSS}</style>
        <div className="aspect-[1/1.414]">
          {/* The same page that is printed. */}
          <div className="banner" style={{ '--c': look.color, '--on': look.onColor } as React.CSSProperties}>
            {look.cover && <div className="cover" style={{ backgroundImage: `url('${look.cover}')` }} />}
            <div className="top">
              <p className="welcome">Welcome</p>
              <h1>{list.title}</h1>
              {(list.eventDate || list.subtitle) && (
                <p className="details">
                  {eventDay(list.eventDate)}
                  {list.eventDate && list.subtitle && <br />}
                  {list.subtitle}
                </p>
              )}
            </div>
            <div className="middle">
              <h2>{text.heading}</h2>
              <div className="qr" ref={qr}>
                <QRCodeSVG value={list.url} size={512} level="M" marginSize={0} title="Code to scan" />
              </div>
              <ol>
                {text.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </div>
            <p className="address">{list.url.replace(/^https?:\/\//, '')}</p>
          </div>
        </div>
      </div>
      <div className="space-y-5">
        {!host && w.replies && <HostLink {...{ list, send, busy }} />}
        <SectionCard>
          <SectionCardHeader title="Print the banner" description="It fits any size, from a card on each table to a stand at the door. Scan it once yourself before the day." />
          <SectionCardBody className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => printBanner(list, svg(), look)}>
              <Printer className="size-4" />
              Print or save as PDF
            </Button>
            <Button type="button" variant="outline" onClick={download}>
              <Download className="size-4" />
              Only the code
            </Button>
          </SectionCardBody>
        </SectionCard>
        <SectionCard>
          <SectionCardHeader title="Send the link" description={`${list.replies ? 'On the invitation' : 'In a message'} or in your WhatsApp group. It is the same page as the code, and keeps working when you change the list.`} />
          <SectionCardBody className="flex gap-2">
            <Input readOnly aria-label={`Link for your ${visitors}`} value={list.url} onFocus={(e) => e.currentTarget.select()} />
            <Button type="button" variant="outline" onClick={() => void copy()}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </SectionCardBody>
        </SectionCard>
        <SectionCard>
          <SectionCardHeader title="Use a tablet at the door" description={`For ${visitors} without a phone. It clears itself after each one, so the next one starts fresh.`} />
          <SectionCardBody>
            <Button variant="outline" nativeButton={false} render={<a href={`${list.url}?tablet=1`} target="_blank" rel="noreferrer" />}>
              <TabletSmartphone className="size-4" />
              Open on this device
            </Button>
          </SectionCardBody>
        </SectionCard>
      </div>
    </div>
  );
}
