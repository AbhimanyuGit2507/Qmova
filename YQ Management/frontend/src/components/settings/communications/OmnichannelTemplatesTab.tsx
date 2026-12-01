import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import {
  MessageSquare,
  Mail,
  Bell,
  Smartphone,
  CheckCircle2,
  Calendar,
  Sparkles,
  ExternalLink,
  Save,
  Loader2,
  Copy,
} from 'lucide-react';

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
    pushTitle: '🔔 It is Your Turn Now!',
    pushBody: 'Please proceed immediately to {{roomName}} (Ticket {{ticketNumber}}).',
    pwaBanner: '🚨 YOUR TURN: Please proceed to {{roomName}} now!',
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
  const [activeChannel, setActiveChannel] = useState<'whatsapp' | 'email' | 'push' | 'pwa'>('whatsapp');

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

  const loadTemplateValues = React.useCallback((id: string, data: any) => {
    const t = TEMPLATES_LIST.find((item) => item.id === id) || TEMPLATES_LIST[0];
    const savedWa = Array.isArray(data?.whatsapp)
      ? data.whatsapp.find((w: any) => w.key === id)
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

  React.useEffect(() => {
    if (savedTemplates) {
      loadTemplateValues(selectedEventId, savedTemplates);
    }
  }, [savedTemplates, selectedEventId, loadTemplateValues]);

  const handleSelectEvent = (id: string) => {
    setSelectedEventId(id);
    loadTemplateValues(id, savedTemplates);
  };

  const insertVariable = (variable: string) => {
    if (activeChannel === 'whatsapp') {
      setWhatsappBody((prev) => prev + ' ' + variable);
    } else if (activeChannel === 'email') {
      setEmailBody((prev) => prev + ' ' + variable);
    } else if (activeChannel === 'push') {
      setPushBody((prev) => prev + ' ' + variable);
    } else if (activeChannel === 'pwa') {
      setPwaBanner((prev) => prev + ' ' + variable);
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
      await queryClient.invalidateQueries({ queryKey: ['communication', 'templates', 'omnichannel'] });
      toast.success('Omnichannel template (WhatsApp, Email, Push, PWA) saved!');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Event Selector Pills */}
      <div className="flex gap-2 flex-wrap border-b border-border dark:border-dark-border pb-4">
        {TEMPLATES_LIST.map((tpl) => (
          <button
            key={tpl.id}
            onClick={() => handleSelectEvent(tpl.id)}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              selectedEventId === tpl.id
                ? 'bg-primary text-white shadow-sm'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {tpl.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN: EDITING WORKSPACE */}
        <div className="lg:col-span-7 space-y-6">
          {/* Channel Format Switcher */}
          <div className="flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl w-max border border-border dark:border-dark-border">
            <button
              onClick={() => setActiveChannel('whatsapp')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                activeChannel === 'whatsapp'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
            </button>
            <button
              onClick={() => setActiveChannel('email')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                activeChannel === 'email' ? 'bg-blue-600 text-white shadow-sm' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Mail className="w-3.5 h-3.5" /> Email SES
            </button>
            <button
              onClick={() => setActiveChannel('push')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                activeChannel === 'push' ? 'bg-purple-600 text-white shadow-sm' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Bell className="w-3.5 h-3.5" /> Web Push
            </button>
            <button
              onClick={() => setActiveChannel('pwa')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                activeChannel === 'pwa' ? 'bg-amber-600 text-white shadow-sm' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> Live PWA
            </button>
          </div>

          {/* Dynamic Variable Chips */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
              Insert Dynamic Variable
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DYNAMIC_VARIABLES.map((v) => (
                <button
                  key={v}
                  onClick={() => insertVariable(v)}
                  className="px-2.5 py-1 text-[11px] font-mono rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 transition-colors"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* WHATSAPP EDITOR */}
          {activeChannel === 'whatsapp' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                <span>
                  Meta Template Name: <strong className="font-mono">{selectedTemplate.metaTemplateName}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-200/60 dark:bg-emerald-900 text-[10px] font-bold uppercase">
                  Utility Category
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Template Body Text
                </label>
                <textarea
                  rows={6}
                  value={whatsappBody}
                  onChange={(e) => setWhatsappBody(e.target.value)}
                  className="w-full p-3 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-border dark:border-dark-border text-xs flex items-center justify-between">
                <span className="text-zinc-500">Interactive Dynamic Button:</span>
                <span className="font-semibold text-emerald-600">🔗 Live Ticket Tracker (URL)</span>
              </div>
            </div>
          )}

          {/* EMAIL SES EDITOR */}
          {activeChannel === 'email' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Subject Line
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Email Body Copy (Rendered inside React Email Brand Layout)
                </label>
                <textarea
                  rows={6}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full p-3 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-800 dark:text-blue-300 flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>Automatically attaches a synchronized .ics Google/Apple Calendar invitation.</span>
              </div>
            </div>
          )}

          {/* WEB PUSH EDITOR */}
          {activeChannel === 'push' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Lock-Screen Title
                </label>
                <input
                  type="text"
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Lock-Screen Body Text
                </label>
                <textarea
                  rows={4}
                  value={pushBody}
                  onChange={(e) => setPushBody(e.target.value)}
                  className="w-full p-3 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                />
              </div>
            </div>
          )}

          {/* LIVE PWA EDITOR */}
          {activeChannel === 'pwa' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                PWA live banners display immediately inside the open tracker tab alongside Web Audio API chimes and screen wake lock.
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5">
                  Live Banner Message
                </label>
                <input
                  type="text"
                  value={pwaBanner}
                  onChange={(e) => setPwaBanner(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>
            </div>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2.5 text-xs font-bold rounded-xl bg-primary hover:bg-primary/90 text-white transition-colors flex items-center gap-2 shadow-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Omnichannel Template
          </button>
        </div>

        {/* RIGHT COLUMN: HIGH-FIDELITY SMARTPHONE PREVIEW */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="w-[300px] h-[580px] bg-zinc-950 rounded-[40px] p-3 shadow-2xl border-4 border-zinc-800 relative flex flex-col">
            {/* Phone Notch */}
            <div className="w-24 h-4 bg-zinc-800 rounded-b-xl self-center mb-3 flex items-center justify-center">
              <div className="w-2.5 h-2.5 rounded-full bg-zinc-900" />
            </div>

            {/* Screen Content */}
            <div className="flex-1 bg-zinc-900 rounded-[28px] overflow-hidden p-4 flex flex-col justify-between text-white text-xs">
              {activeChannel === 'whatsapp' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-zinc-800">
                    <div className="w-7 h-7 rounded-full bg-emerald-600 flex items-center justify-center font-bold text-[10px]">
                      Q
                    </div>
                    <div>
                      <div className="font-bold text-[11px]">Qmova Verified</div>
                      <div className="text-[9px] text-zinc-400">Official Business Account</div>
                    </div>
                  </div>

                  {/* Message Bubble */}
                  <div className="bg-emerald-950/80 border border-emerald-800/60 rounded-2xl rounded-tl-sm p-3 space-y-2 text-[11px] leading-relaxed">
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
                    <div className="pt-2 border-t border-emerald-800/40 text-center">
                      <span className="text-emerald-400 font-bold text-[10px]">🔗 View Live Ticket</span>
                    </div>
                  </div>
                </div>
              )}

              {activeChannel === 'email' && (
                <div className="space-y-3 bg-white text-zinc-900 rounded-xl p-3 h-full overflow-y-auto">
                  <div className="border-b pb-2">
                    <div className="text-[9px] text-zinc-400">From: Qmova Notifications</div>
                    <div className="font-bold text-xs">{emailSubject.replace('{{serviceName}}', 'Consultation')}</div>
                  </div>
                  <div className="text-[10px] space-y-2 text-zinc-600 whitespace-pre-line leading-relaxed">
                    {emailBody
                      .replace('{{patientName}}', 'Jane Doe')
                      .replace('{{serviceName}}', 'Consultation')
                      .replace('{{dateTime}}', 'Tomorrow 10:00 AM')
                      .replace('{{venueName}}', 'Main Clinic')
                      .replace('{{staffName}}', 'Dr. Makambeni')}
                  </div>
                  <div className="p-2 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[9px] font-bold text-center">
                    📅 invite.ics (Calendar Attached)
                  </div>
                </div>
              )}

              {activeChannel === 'push' && (
                <div className="space-y-3 pt-8">
                  <div className="text-[10px] text-center text-zinc-400">Lock Screen Notification</div>
                  <div className="p-3 rounded-2xl bg-zinc-800/90 border border-zinc-700/60 shadow-lg space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold text-purple-400 flex items-center gap-1">
                        <Bell className="w-3 h-3" /> Qmova Alert
                      </span>
                      <span className="text-zinc-500">now</span>
                    </div>
                    <div className="font-bold text-xs text-white">
                      {pushTitle.replace('{{serviceName}}', 'Consultation').replace('{{ticketNumber}}', 'A-42')}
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
                  <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-bold text-center animate-pulse">
                    {pwaBanner.replace('{{dateTime}}', '10:00 AM').replace('{{roomName}}', 'Room 102')}
                  </div>
                  <div className="text-[10px] text-center text-zinc-500">Live Sound Chime Playing 🔔</div>
                </div>
              )}

              <div className="text-center text-[9px] text-zinc-500">Live Customer View Simulation</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

