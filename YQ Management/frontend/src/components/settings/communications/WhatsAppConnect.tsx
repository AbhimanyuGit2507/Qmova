import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, MessageSquare, QrCode, Send } from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { useWhatsapp } from '../../../hooks/useWhatsapp';
import { OfficialWhatsApp, type OfficialHealth } from './OfficialWhatsApp';
import { WhatsAppUsage } from './WhatsAppUsage';
import {
  Badge,
  Button,
  ChoiceCard,
  Dialog,
  DialogDescription,
  DialogTitle,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
} from '../../ui';

type Choice = 'META_CLOUD' | 'EVOLUTION';

interface Workspace {
  whatsappProvider?: string | null;
  whatsappInstanceId?: string | null;
}

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export default function WhatsAppConnect() {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Choice | null>(null);
  const [confirming, setConfirming] = useState<'qr' | 'disconnect' | null>(null);
  const [testPhone, setTestPhone] = useState('');

  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi<Workspace>('/tenant/me'),
  });
  const { data: health } = useQuery({
    queryKey: ['whatsapp', 'meta', 'health'],
    queryFn: () => fetchApi<OfficialHealth>('/whatsapp/meta/health'),
    refetchInterval: 60000,
  });
  const { statusQuery, connectMutation, disconnectMutation } = useWhatsapp();

  const status = statusQuery.data;
  const isOpen = status?.state === 'open';
  const officialActive = isOpen && status?.provider === 'META_CLOUD';
  const phoneActive = isOpen && !officialActive;
  const choice: Choice =
    picked ?? (tenant?.whatsappProvider === 'EVOLUTION' ? 'EVOLUTION' : 'META_CLOUD');

  const useOther = useMutation({
    mutationFn: (provider: Choice) =>
      fetchApi('/whatsapp/provider/switch', {
        method: 'POST',
        body: JSON.stringify({ provider }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-status'] });
      toast.success('Messages now go out this way.');
    },
    onError: (err) => toast.error(errorText(err, 'That could not be changed.')),
  });

  const sendTest = useMutation({
    mutationFn: () =>
      fetchApi<{ success: boolean; reason?: string; error?: string }>('/whatsapp/test', {
        method: 'POST',
        body: JSON.stringify({
          phone: testPhone,
          message: 'This is a test message. WhatsApp is set up correctly.',
        }),
      }),
    onSuccess: (res) =>
      res?.success
        ? toast.success('Test message sent. Check your phone.')
        : toast.error(res?.reason || 'The test message was not sent.'),
    onError: (err) => toast.error(errorText(err, 'The test message was not sent.')),
  });

  const connectByQr = () => {
    setConfirming(null);
    connectMutation.mutate(undefined, {
      onError: (err) => toast.error(errorText(err, 'The QR code could not be created.')),
    });
  };
  const disconnect = () => {
    setConfirming(null);
    disconnectMutation.mutate(undefined, {
      onSuccess: () => toast.success('WhatsApp is disconnected.'),
      onError: (err) => toast.error(errorText(err, 'WhatsApp could not be disconnected.')),
    });
  };

  return (
    <div className="space-y-6">
      <SectionCard id="wa-step-1">
        <SectionCardHeader
          icon={<MessageSquare className="text-success" />}
          title="Connect WhatsApp"
          description="Send booking updates, reminders and replies from your own business number."
          actions={
            <Badge dot tone={isOpen ? 'success' : 'neutral'}>
              {isOpen ? 'Connected' : 'Not connected'}
            </Badge>
          }
        />
        <SectionCardBody className="space-y-5">
          <div role="radiogroup" aria-label="How to connect WhatsApp" className="grid gap-3 md:grid-cols-2">
            <ChoiceCard
              type="radio"
              name="whatsapp-connection"
              checked={choice === 'META_CLOUD'}
              disabled={isLoading}
              onChange={() => setPicked('META_CLOUD')}
            >
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-on-surface">
                Official WhatsApp Business
                <Badge size="sm" tone="success">
                  {officialActive ? 'In use' : 'Recommended'}
                </Badge>
              </span>
              <span className="mt-1 block text-sm text-on-surface-variant">
                Approved by WhatsApp. Reliable, and does not depend on a phone staying online.
              </span>
            </ChoiceCard>
            <ChoiceCard
              type="radio"
              name="whatsapp-connection"
              checked={choice === 'EVOLUTION'}
              disabled={isLoading}
              onChange={() => setPicked('EVOLUTION')}
            >
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-on-surface">
                QR code scan
                <Badge size="sm" tone="warning">
                  {phoneActive ? 'In use · Unofficial' : 'Unofficial'}
                </Badge>
              </span>
              <span className="mt-1 block text-sm text-on-surface-variant">
                Links a phone you already use. WhatsApp does not allow this for business sending and
                can ban the number.
              </span>
            </ChoiceCard>
          </div>

          {choice === 'META_CLOUD' ? (
            <>
              {phoneActive && health?.valid && (
                <Notice
                  tone="info"
                  title="Your official number is ready"
                  action={
                    <Button
                      type="button"
                      size="sm"
                      loading={useOther.isPending}
                      onClick={() => useOther.mutate('META_CLOUD')}
                    >
                      Use it now
                    </Button>
                  }
                >
                  Messages still go out from the phone linked by QR code.
                </Notice>
              )}
              <OfficialWhatsApp health={health} />
            </>
          ) : (
            <div className="space-y-4">
              <Notice tone="warning" icon={<AlertTriangle />} title="Your number could be banned">
                This is not an official WhatsApp connection. WhatsApp can block the number for good,
                without warning, and you would lose its chats. Do not use a number you cannot afford
                to lose.
              </Notice>

              {officialActive ? (
                <p className="text-sm text-on-surface-variant">
                  You are using the official connection, which is the safer choice.
                  {tenant?.whatsappInstanceId
                    ? ' You can go back to the phone you linked before.'
                    : ' Disconnect it first if you want to link a phone instead.'}
                </p>
              ) : phoneActive ? (
                <p className="text-sm text-on-surface">
                  A phone is linked
                  {status?.connectedNumber ? ` (${status.connectedNumber})` : ''}. Keep it switched on
                  and online.
                </p>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  loading={connectMutation.isPending}
                  onClick={() => setConfirming('qr')}
                >
                  <QrCode className="size-4" />
                  {status?.qr ? 'Get a new QR code' : 'Show QR code'}
                </Button>
              )}

              {officialActive && tenant?.whatsappInstanceId && (
                <Button
                  type="button"
                  variant="outline"
                  loading={useOther.isPending}
                  onClick={() => useOther.mutate('EVOLUTION')}
                >
                  Use the linked phone instead
                </Button>
              )}

              {!isOpen && status?.qr && (
                <div className="flex flex-col items-center gap-5 rounded-xl border border-border bg-card p-4 sm:flex-row">
                  <div className="rounded-lg border border-border bg-white p-2">
                    {status.qr.startsWith('data:image') ? (
                      // eslint-disable-next-line @next/next/no-img-element -- inline data image
                      <img src={status.qr} alt="WhatsApp QR code" className="size-48 object-contain" />
                    ) : (
                      <QRCodeSVG value={status.qr} size={192} />
                    )}
                  </div>
                  <ol className="list-decimal space-y-1.5 pl-5 text-sm text-on-surface">
                    <li>Open WhatsApp on the phone.</li>
                    <li>Go to Settings, then Linked devices.</li>
                    <li>Tap Link a device and point the camera at this code.</li>
                  </ol>
                </div>
              )}
            </div>
          )}
        </SectionCardBody>

        {isOpen && (
          <SectionCardFooter
            hint={
              <Button
                type="button"
                variant="destructive-soft"
                size="sm"
                loading={disconnectMutation.isPending}
                onClick={() => setConfirming('disconnect')}
              >
                Disconnect WhatsApp
              </Button>
            }
          >
            <form
              className="flex min-w-0 flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (testPhone.trim()) sendTest.mutate();
              }}
            >
              <Input
                type="tel"
                aria-label="Phone number for a test message"
                placeholder="+27 82 123 4567"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                className="w-44"
              />
              <Button type="submit" variant="outline" loading={sendTest.isPending}>
                <Send className="size-4" />
                Send test
              </Button>
            </form>
          </SectionCardFooter>
        )}
      </SectionCard>

      {health?.configured && <WhatsAppUsage />}

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogTitle>
          {confirming === 'disconnect' ? 'Disconnect WhatsApp?' : 'Link this phone anyway?'}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm">
          {confirming === 'disconnect'
            ? 'Customers will stop getting WhatsApp messages from you until you connect again.'
            : 'WhatsApp can ban this number at any time because the connection is unofficial. We cannot get a banned number back. Official WhatsApp Business is the approved way to send from your own number.'}
        </DialogDescription>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
            Cancel
          </Button>
          {confirming === 'disconnect' ? (
            <Button type="button" variant="destructive" onClick={disconnect}>
              Disconnect
            </Button>
          ) : (
            <Button type="button" variant="destructive" onClick={connectByQr}>
              I accept the risk, show the code
            </Button>
          )}
        </div>
      </Dialog>
    </div>
  );
}
