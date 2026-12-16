import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bell,
  Calendar,
  Loader2,
  Mail,
  MessageSquare,
  Save,
  Smartphone,
} from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import {
  Badge,
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Tabs,
  Textarea,
} from '../../ui';

interface TemplateDef {
  id: string;
  name: string;
  metaTemplateName: string;
  whatsappBody: string;
  emailSubject: string;
  emailPreheader: string;
  emailBody: string;
  pushTitle: string;
  pushBody: string;
  pwaBanner: string;
}

const TEMPLATES_LIST: TemplateDef[] = [
  {
    id: 'APPOINTMENT_CONFIRMED',
    name: 'Appointment Confirmation',
    metaTemplateName: 'appointment_confirmation_v1',
    whatsappBody:
      'Hi {{patientName}}, your appointment for *{{serviceName}}* at *{{venueName}}* is confirmed for *{{dateTime}}*.\n\nTap below to view directions and your live queue ticket:',
    emailSubject: 'Confirmed: {{serviceName}} on {{dateTime}} - {{venueName}}',
    emailPreheader: 'Your consultation is confirmed with calendar invite attached.',
    emailBody:
      'Dear {{patientName}},\n\nYour upcoming consultation for {{serviceName}} has been scheduled and confirmed.\n\nDate & Time: {{dateTime}}\nLocation: {{venueName}}\nPractitioner: {{staffName}}\n\nPlease tap the link below to track live arrival times or make changes:',
    pushTitle: 'Appointment Confirmed: {{serviceName}}',
    pushBody: 'Scheduled for {{dateTime}} at {{venueName}}. Tap to view details.',
    pwaBanner: 'Your appointment is confirmed for {{dateTime}}.',
  },
  {
    id: 'WALK_IN_CHECKIN',
    name: 'Walk-in Queue Ticket Issued',
    metaTemplateName: 'queue_ticket_issued_v1',
    whatsappBody:
      'Hi {{patientName}}, your queue ticket is *{{ticketNumber}}* for *{{serviceName}}* at {{venueName}}.\n\nYour estimated wait is *{{etaMinutes}} mins* (Position: {{queuePosition}}).\n\nTrack your live turn here:',
    emailSubject: 'Your Queue Ticket: {{ticketNumber}} - {{venueName}}',
    emailPreheader: 'Track your live position and wait time in real time.',
    emailBody:
      'Hi {{patientName}},\n\nYour walk-in queue ticket {{ticketNumber}} has been issued.\nPosition: {{queuePosition}}\nEstimated Wait: {{etaMinutes}} minutes.\n\nKeep your tracker open for instant updates.',
    pushTitle: 'Ticket {{ticketNumber}} Issued',
    pushBody: 'You are #{{queuePosition}} in line (Est. wait: {{etaMinutes}}m).',
    pwaBanner: 'Ticket {{ticketNumber}} active — Position: #{{queuePosition}}',
  },
  {
    id: 'APPOINTMENT_REMINDER_24H',
    name: '24-Hour Pre-Visit Reminder',
    metaTemplateName: 'appointment_reminder_24h_v1',
    whatsappBody:
      'Hi {{patientName}}, this is a reminder for your appointment tomorrow at *{{dateTime}}* at *{{venueName}}*.\n\nPlease confirm your arrival or reschedule if needed:',
    emailSubject: 'Reminder: Appointment Tomorrow at {{dateTime}}',
    emailPreheader: 'Please confirm your appointment with Dr. {{staffName}}.',
    emailBody:
      'Dear {{patientName}},\n\nThis is a friendly reminder for your scheduled visit tomorrow at {{dateTime}}.\n\nIf you need to reschedule or cancel, please let us know in advance to free up the slot.',
    pushTitle: 'Visit Tomorrow at {{dateTime}}',
    pushBody: 'Consultation with {{staffName}}. Tap to confirm or get directions.',
    pwaBanner: 'Reminder: Scheduled visit tomorrow at {{dateTime}}.',
  },
  {
    id: 'DOCTOR_DELAY_CASCADE',
    name: 'Doctor Delay Cascade',
    metaTemplateName: 'schedule_delay_alert_v1',
    whatsappBody:
      'Hi {{patientName}}, your practitioner is currently running *{{delayMinutes}} minutes* behind schedule. Your revised estimated time is *{{revisedTime}}*.\n\nTrack updated times live:',
    emailSubject: 'Schedule Update: {{delayMinutes}} Minute Delay Notice',
    emailPreheader: 'Your appointment has been adjusted to {{revisedTime}}.',
    emailBody:
      'Dear {{patientName}},\n\nDue to an urgent case, your consultation has been delayed by approximately {{delayMinutes}} minutes.\n\nYour revised estimated time is {{revisedTime}}.',
    pushTitle: 'Schedule Delay Notice',
    pushBody: 'Practitioner running {{delayMinutes}}m behind. New ETA: {{revisedTime}}.',
    pwaBanner: 'Schedule delay notice: +{{delayMinutes}} mins.',
  },
  {
    id: 'TICKET_CALLED_URGENT',
    name: 'Ticket Called ("Your Turn Now")',
    metaTemplateName: 'ticket_called_urgent_v1',
    whatsappBody:
      '🚨 *Ticket {{ticketNumber}}* — It is your turn! Please proceed immediately to *{{roomName}}* for your consultation with *{{staffName}}*.\n\nTap to view counter directions:',
    emailSubject: 'Your Turn Now: Please Proceed to {{roomName}}',
    emailPreheader: 'Practitioner {{staffName}} is ready for you.',
    emailBody:
      'Hi {{patientName}},\n\nYour ticket {{ticketNumber}} has just been called. Please proceed directly to {{roomName}}.',
    pushTitle: 'It is Your Turn Now!',
    pushBody: 'Please proceed immediately to {{roomName}} (Ticket {{ticketNumber}}).',
    pwaBanner: 'YOUR TURN: Please proceed to {{roomName}} now!',
  },
];

const DYNAMIC_VARIABLES = [
  '{{patientName}}',
  '{{ticketNumber}}',
  '{{serviceName}}',
  '{{venueName}}',
  '{{dateTime}}',
  '{{roomName}}',
  '{{staffName}}',
  '{{queuePosition}}',
  '{{etaMinutes}}',
  '{{trackingUrl}}',
];

export default function OmnichannelTemplatesTab() {
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('APPOINTMENT_CONFIRMED');
  const [activeChannel, setActiveChannel] = useState<'whatsapp' | 'email' | 'push' | 'pwa'>(
    'whatsapp',
  );

  const { data: savedTemplates } = useQuery({
    queryKey: ['communication', 'templates', 'omnichannel'],
    queryFn: () => fetchApi('/communication/templates/omnichannel'),
  });

  const selectedTemplate = TEMPLATES_LIST.find((t) => t.id === selectedEventId) || TEMPLATES_LIST[0];

  const [whatsappBody, setWhatsappBody] = useState(selectedTemplate.whatsappBody);
  const [emailSubject, setEmailSubject] = useState(selectedTemplate.emailSubject);
  const [emailBody, setEmailBody] = useState(selectedTemplate.emailBody);
  const [pushTitle, setPushTitle] = useState(selectedTemplate.pushTitle);
  const [pushBody, setPushBody] = useState(selectedTemplate.pushBody);
  const [pwaBanner, setPwaBanner] = useState(selectedTemplate.pwaBanner);
  const [saving, setSaving] = useState(false);

  const loadTemplateValues = React.useCallback((id: string, data: AnyFixMe) => {
    const t = TEMPLATES_LIST.find((item) => item.id === id) || TEMPLATES_LIST[0];
    const savedWa = Array.isArray(data?.whatsapp)
      ? data.whatsapp.find((w: AnyFixMe) => w.key === id)
      : null;
    const savedEmail = data?.emailOverrides?.[id];
    const savedPush = data?.pushOverrides?.[id];
    const savedPwa = data?.pwaOverrides?.[id];

    setWhatsappBody(savedWa?.content || t.whatsappBody);
    setEmailSubject(savedEmail?.subject || t.emailSubject);
    setEmailBody(savedEmail?.customBody || t.emailBody);
    setPushTitle(savedPush?.title || t.pushTitle);
    setPushBody(savedPush?.body || t.pushBody);
    setPwaBanner(savedPwa?.banner || t.pwaBanner);
  }, []);

  // Refill the editors when the saved templates arrive or change.
  const [loadedFrom, setLoadedFrom] = useState<unknown>(null);
  if (savedTemplates && savedTemplates !== loadedFrom) {
    setLoadedFrom(savedTemplates);
    loadTemplateValues(selectedEventId, savedTemplates);
  }

  const handleSelectEvent = (id: string) => {
    setSelectedEventId(id);
    loadTemplateValues(id, savedTemplates);
  };

  const insertVariable = (variable: string) => {
    if (activeChannel === 'whatsapp') {
      setWhatsappBody((prev) => `${prev} ${variable}`);
    } else if (activeChannel === 'email') {
      setEmailBody((prev) => `${prev} ${variable}`);
    } else if (activeChannel === 'push') {
      setPushBody((prev) => `${prev} ${variable}`);
    } else if (activeChannel === 'pwa') {
      setPwaBanner((prev) => `${prev} ${variable}`);
    }
    toast.success(`Inserted ${variable}`);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetchApi(`/communication/templates/omnichannel/${selectedTemplate.id}`, {
        method: 'POST',
        body: JSON.stringify({
          whatsappBody,
          emailSubject,
          emailBody,
          pushTitle,
          pushBody,
          pwaBanner,
        }),
      });
      await queryClient.invalidateQueries({
        queryKey: ['communication', 'templates', 'omnichannel'],
      });
      toast.success('Omnichannel template (WhatsApp, Email, Push, PWA) saved!');
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Tabs
        variant="pills"
        aria-label="Communication event templates"
        value={selectedEventId}
        onChange={handleSelectEvent}
        items={TEMPLATES_LIST.map((tpl) => ({
          id: tpl.id,
          label: tpl.name,
        }))}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Editing Workspace */}
        <div className="lg:col-span-7">
          <SectionCard>
            <SectionCardHeader
              title={selectedTemplate.name}
              description="Customize multi-channel copy for WhatsApp, Email, Web Push, and live PWA banners."
              actions={
                <Tabs
                  variant="pills"
                  aria-label="Template channel switcher"
                  value={activeChannel}
                  onChange={setActiveChannel}
                  items={[
                    {
                      id: 'whatsapp',
                      label: 'WhatsApp',
                      icon: <MessageSquare className="size-3.5" />,
                    },
                    { id: 'email', label: 'Email SES', icon: <Mail className="size-3.5" /> },
                    { id: 'push', label: 'Web Push', icon: <Bell className="size-3.5" /> },
                    { id: 'pwa', label: 'Live PWA', icon: <Smartphone className="size-3.5" /> },
                  ]}
                />
              }
            />

            <SectionCardBody className="space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-medium text-on-surface-variant">
                  Insert Dynamic Variable
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DYNAMIC_VARIABLES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insertVariable(v)}
                      className="cursor-pointer rounded-md border border-border bg-surface-container-low px-2.5 py-1 font-mono text-[11px] text-on-surface transition-colors hover:bg-surface-container"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              {activeChannel === 'whatsapp' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-container-low px-3.5 py-2.5 text-xs">
                    <span className="text-on-surface-variant">
                      Meta Template Name:{' '}
                      <strong className="font-mono text-on-surface">
                        {selectedTemplate.metaTemplateName}
                      </strong>
                    </span>
                    <Badge tone="success" size="sm">
                      Utility Category
                    </Badge>
                  </div>

                  <Field label="Template Body Text">
                    <Textarea
                      rows={6}
                      value={whatsappBody}
                      onChange={(e) => setWhatsappBody(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </Field>

                  <div className="flex items-center justify-between rounded-lg border border-border bg-surface-container-low px-3.5 py-2.5 text-xs">
                    <span className="text-on-surface-variant">Interactive Dynamic Button</span>
                    <span className="font-medium text-success">Live Ticket Tracker (URL)</span>
                  </div>
                </div>
              )}

              {activeChannel === 'email' && (
                <div className="space-y-4">
                  <Field label="Subject Line">
                    <Input
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                    />
                  </Field>

                  <Field label="Email Body Copy (Rendered inside brand layout)">
                    <Textarea
                      rows={6}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </Field>

                  <Notice tone="info" icon={<Calendar />} className="text-xs">
                    Automatically attaches a synchronized .ics Google/Apple Calendar invitation.
                  </Notice>
                </div>
              )}

              {activeChannel === 'push' && (
                <div className="space-y-4">
                  <Field label="Lock-Screen Title">
                    <Input
                      type="text"
                      value={pushTitle}
                      onChange={(e) => setPushTitle(e.target.value)}
                    />
                  </Field>

                  <Field label="Lock-Screen Body Text">
                    <Textarea
                      rows={4}
                      value={pushBody}
                      onChange={(e) => setPushBody(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </Field>
                </div>
              )}

              {activeChannel === 'pwa' && (
                <div className="space-y-4">
                  <Notice tone="warning" className="text-xs">
                    PWA live banners display immediately inside the open tracker tab alongside audio
                    chimes and screen wake lock.
                  </Notice>
                  <Field label="Live Banner Message">
                    <Input
                      type="text"
                      value={pwaBanner}
                      onChange={(e) => setPwaBanner(e.target.value)}
                    />
                  </Field>
                </div>
              )}
            </SectionCardBody>

            <SectionCardFooter hint="Saves changes for WhatsApp, Email, Web Push, and PWA on this event.">
              <Button type="button" onClick={handleSave} disabled={saving} loading={saving}>
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save Omnichannel Template
              </Button>
            </SectionCardFooter>
          </SectionCard>
        </div>

        {/* Right Customer Preview Device */}
        <div className="flex justify-center lg:col-span-5">
          <SectionCard className="w-full">
            <SectionCardHeader
              icon={<Smartphone />}
              title="Live Device Preview"
              actions={
                <Badge tone="neutral" size="sm">
                  {activeChannel.toUpperCase()}
                </Badge>
              }
            />
            <SectionCardBody className="flex justify-center">
              <div className="relative flex h-[540px] w-[290px] flex-col rounded-[36px] border-4 border-zinc-800 bg-zinc-950 p-3 shadow-lg">
                <div className="mb-3 flex h-4 w-24 items-center justify-center self-center rounded-b-xl bg-zinc-800">
                  <div className="size-2.5 rounded-full bg-zinc-900" />
                </div>

                <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-[24px] bg-zinc-900 p-4 text-xs text-white">
                  {activeChannel === 'whatsapp' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 border-b border-zinc-800 pb-2">
                        <div className="flex size-7 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold">
                          Q
                        </div>
                        <div>
                          <div className="text-[11px] font-bold">Qmova Verified</div>
                          <div className="text-[9px] text-zinc-400">Official Business Account</div>
                        </div>
                      </div>

                      <div className="space-y-2 rounded-2xl rounded-tl-sm border border-emerald-800/60 bg-emerald-950/80 p-3 text-[11px] leading-relaxed">
                        <p className="whitespace-pre-line">
                          {whatsappBody
                            .replace('{{patientName}}', 'Jane Doe')
                            .replace('{{serviceName}}', 'Cardiology Check')
                            .replace('{{venueName}}', 'Mediclinic Room 4')
                            .replace('{{dateTime}}', 'Tomorrow 10:00 AM')
                            .replace('{{ticketNumber}}', 'A-42')
                            .replace('{{roomName}}', 'Room 102')
                            .replace('{{staffName}}', 'Dr. Makambeni')
                            .replace('{{delayMinutes}}', '25')
                            .replace('{{revisedTime}}', '10:25 AM')
                            .replace('{{etaMinutes}}', '15')
                            .replace('{{queuePosition}}', '2')}
                        </p>
                        <div className="border-t border-emerald-800/40 pt-2 text-center">
                          <span className="text-[10px] font-bold text-emerald-400">
                            View Live Ticket
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeChannel === 'email' && (
                    <div className="h-full space-y-3 overflow-y-auto rounded-xl bg-white p-3 text-zinc-900">
                      <div className="border-b pb-2">
                        <div className="text-[9px] text-zinc-400">From: Qmova Notifications</div>
                        <div className="text-xs font-bold">
                          {emailSubject.replace('{{serviceName}}', 'Consultation')}
                        </div>
                      </div>
                      <div className="whitespace-pre-line text-[10px] leading-relaxed text-zinc-600">
                        {emailBody
                          .replace('{{patientName}}', 'Jane Doe')
                          .replace('{{serviceName}}', 'Consultation')
                          .replace('{{dateTime}}', 'Tomorrow 10:00 AM')
                          .replace('{{venueName}}', 'Main Clinic')
                          .replace('{{staffName}}', 'Dr. Makambeni')}
                      </div>
                      <div className="rounded border border-blue-200 bg-blue-50 p-2 text-center text-[9px] font-bold text-blue-800">
                        invite.ics (Calendar Attached)
                      </div>
                    </div>
                  )}

                  {activeChannel === 'push' && (
                    <div className="space-y-3 pt-8">
                      <div className="text-center text-[10px] text-zinc-400">
                        Lock Screen Notification
                      </div>
                      <div className="space-y-1 rounded-2xl border border-zinc-700/60 bg-zinc-800/90 p-3 shadow-lg">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="flex items-center gap-1 font-bold text-purple-400">
                            <Bell className="size-3" /> Qmova Alert
                          </span>
                          <span className="text-zinc-500">now</span>
                        </div>
                        <div className="text-xs font-bold text-white">
                          {pushTitle
                            .replace('{{serviceName}}', 'Consultation')
                            .replace('{{ticketNumber}}', 'A-42')}
                        </div>
                        <div className="text-[11px] text-zinc-300">
                          {pushBody
                            .replace('{{dateTime}}', 'Tomorrow at 10:00')
                            .replace('{{roomName}}', 'Room 102')
                            .replace('{{ticketNumber}}', 'A-42')}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeChannel === 'pwa' && (
                    <div className="space-y-3 pt-6">
                      <div className="rounded-xl border border-amber-500/40 bg-amber-500/20 p-3 text-center text-xs font-bold text-amber-200">
                        {pwaBanner
                          .replace('{{dateTime}}', '10:00 AM')
                          .replace('{{roomName}}', 'Room 102')}
                      </div>
                      <div className="text-center text-[10px] text-zinc-500">
                        Live Sound Chime Active
                      </div>
                    </div>
                  )}

                  <div className="text-center text-[9px] text-zinc-500">
                    Live Customer View Simulation
                  </div>
                </div>
              </div>
            </SectionCardBody>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
