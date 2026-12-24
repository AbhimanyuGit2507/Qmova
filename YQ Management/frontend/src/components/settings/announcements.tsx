import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Megaphone, PlayCircle, Save, Tv } from 'lucide-react';
import {
  normalizeTtsConfig,
  normalizeTvDisplayConfig,
  type TtsAnnouncementConfig,
  type TtsChimeStyle,
  type TtsEmotion,
  type TvDisplayConfig,
  type TvTheme,
} from '@yq/shared';
import { fetchApi } from '@/lib/api';
import { playAnnouncementSequence } from '@/lib/tts-player';
import { tvPrivacyModeFor } from '@/lib/tv-privacy';
import { cn } from '@/lib/utils';
import { PremiumFeatureGate } from '../PremiumFeatureGate';
import {
  Button,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
  Textarea,
  fieldBase,
} from '../ui';
import { SwitchRow } from './SwitchRow';

interface Voice {
  voiceId: string;
  locale: string;
  languageLabel: string;
  name: string;
  gender: 'female' | 'male';
  sampleTemplate: string;
}

const TONES: { id: TtsEmotion; label: string }[] = [
  { id: 'friendly', label: 'Friendly' },
  { id: 'calm', label: 'Calm' },
  { id: 'professional', label: 'Formal' },
  { id: 'energetic', label: 'Upbeat' },
];

const CHIMES: { id: TtsChimeStyle; label: string }[] = [
  { id: 'classic', label: 'Three notes' },
  { id: 'soft', label: 'Soft tone' },
  { id: 'bell', label: 'Bell' },
  { id: 'none', label: 'No sound' },
];

const THEMES: { id: TvTheme; label: string; hint: string; swatch: string }[] = [
  { id: 'obsidian', label: 'Black', hint: 'Best for most TVs.', swatch: 'border-white/20 bg-[#090B10]' },
  {
    id: 'midnight',
    label: 'Dark blue',
    hint: 'Softer in a dim room.',
    swatch: 'border-indigo-400/30 bg-gradient-to-br from-slate-900 to-indigo-950',
  },
  { id: 'daylight', label: 'White', hint: 'For a sunny waiting area.', swatch: 'border-slate-300 bg-slate-50' },
];

const PARTS: { key: 'showClock' | 'showQrCode' | 'showRecentlyServed' | 'showEstimatedWait'; label: string; hint: string }[] = [
  { key: 'showClock', label: 'Clock', hint: 'The time at the top.' },
  { key: 'showQrCode', label: 'QR code to join', hint: 'People scan it to join the line.' },
  { key: 'showEstimatedWait', label: 'How long the wait is', hint: 'An estimate in minutes.' },
  { key: 'showRecentlyServed', label: 'Who is being helped', hint: 'Their tickets, with the person or room.' },
];

const WORDS = [
  { token: '{{token}}', label: 'Ticket number' },
  { token: '{{name}}', label: 'Name' },
  { token: '{{service}}', label: 'Service' },
  { token: '{{resource}}', label: 'Where to go' },
  { token: '{{location}}', label: 'Branch' },
];

const selectClass = cn(fieldBase, 'h-10 cursor-pointer');

/** What the voice says, with buttons for the parts that change per customer. */
function Script({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  return (
    <div className="space-y-2">
      <Field label={label} hint="Words between {{ }} are filled in for each customer.">
        <Textarea value={value} rows={2} onChange={(e) => onChange(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {WORDS.map((w) => (
          <Button
            key={w.token}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange(`${value.trimEnd()} ${w.token}`.trimStart())}
          >
            Add {w.label.toLowerCase()}
          </Button>
        ))}
      </div>
    </div>
  );
}

export default function AnnouncementsSettings() {
  const { data: tenant } = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });
  const { data: voices } = useQuery<Voice[]>({
    queryKey: ['tts', 'voices'],
    queryFn: async () => (await fetchApi('/tts/voices'))?.voices ?? [],
    staleTime: 30 * 60 * 1000,
  });

  if (!tenant || !voices) {
    return (
      <SectionCard>
        <div className="flex h-40 items-center justify-center">
          <Spinner />
        </div>
      </SectionCard>
    );
  }
  return <AnnouncementsForm key={tenant.id} tenant={tenant} voices={voices} />;
}

function AnnouncementsForm({ tenant, voices }: { tenant: AnyFixMe; voices: Voice[] }) {
  const queryClient = useQueryClient();
  const saved = tenant.customerExperience ?? {};
  const [tts, setWholeTts] = useState(() => normalizeTtsConfig(saved.ttsAnnouncements));
  const [tv, setWholeTv] = useState(() => normalizeTvDisplayConfig(saved.tvDisplay));
  const [playing, setPlaying] = useState(false);
  const setTts = (patch: Partial<TtsAnnouncementConfig>) => setWholeTts((prev) => ({ ...prev, ...patch }));
  const setTv = (patch: Partial<TvDisplayConfig>) => setWholeTv((prev) => ({ ...prev, ...patch }));

  const languages = [...new Map(voices.map((v) => [v.locale, v.languageLabel]))];
  const voicesIn = (locale?: string) => voices.filter((v) => v.locale === locale);

  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/tenant/${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ customerExperience: { ...saved, ttsAnnouncements: tts, tvDisplay: tv } }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Saved. Screens that are on change within a minute.');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not save. Try again.'),
  });

  const listen = async () => {
    setPlaying(true);
    try {
      await playAnnouncementSequence(
        tts,
        {
          token: 'A12',
          name: 'Thandi Khumalo',
          service: 'Consultation',
          resource: 'Counter 4',
          location: tenant.name,
        },
        tvPrivacyModeFor(tenant),
        { skipRepeat: true },
      );
    } catch {
      toast.error('Your browser blocked the sound. Check that this tab is not muted.');
    } finally {
      setPlaying(false);
    }
  };

  const saveButton = (
    <Button type="button" size="sm" loading={save.isPending} onClick={() => save.mutate()}>
      <Save className="size-3.5" />
      Save changes
    </Button>
  );

  const languageAndVoice = (
    language: string | undefined,
    voiceId: string | undefined,
    onLanguage: (voice?: Voice, locale?: string) => void,
    onVoice: (voice?: Voice) => void,
  ) => (
    <div className="grid gap-4 md:grid-cols-2">
      <Field label="Language">
        <select
          value={language ?? ''}
          onChange={(e) => onLanguage(voicesIn(e.target.value)[0], e.target.value)}
          className={selectClass}
        >
          {languages.map(([locale, label]) => (
            <option key={locale} value={locale}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Voice">
        <select
          value={voiceId || voicesIn(language)[0]?.voiceId || ''}
          onChange={(e) => onVoice(voices.find((v) => v.voiceId === e.target.value))}
          className={selectClass}
        >
          {voicesIn(language).map((v) => (
            <option key={v.voiceId} value={v.voiceId}>
              {v.name.replace(/ ?Neural/, '')}, {v.gender === 'female' ? 'woman' : 'man'}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Tv strokeWidth={1.75} />}
          title="Lobby screen"
          description="What people see on the TV in your waiting area."
          actions={saveButton}
        />
        <SectionCardBody className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-on-surface">Colours</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={tv.theme === t.id}
                  onClick={() => setTv({ theme: t.id })}
                  className={cn(
                    'flex items-center gap-3 rounded-xl border p-3 text-left transition-colors',
                    tv.theme === t.id
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/25'
                      : 'border-border hover:bg-surface-container-low',
                  )}
                >
                  <span className={cn('size-8 shrink-0 rounded-lg border', t.swatch)} />
                  <span>
                    <span className="block text-sm font-medium text-on-surface">{t.label}</span>
                    <span className="block text-xs text-on-surface-variant">{t.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 md:grid-cols-2">
            {PARTS.map((p) => (
              <SwitchRow
                key={p.key}
                label={p.label}
                hint={p.hint}
                checked={Boolean(tv[p.key])}
                onChange={(on) => setTv({ [p.key]: on })}
              />
            ))}
          </div>
          <Field label="Message along the bottom (optional)" hint="For example your Wi-Fi name, or what to have ready.">
            <Input
              value={tv.tickerMessage || ''}
              maxLength={300}
              onChange={(e) => setTv({ tickerMessage: e.target.value })}
              placeholder="Please have your ID ready when we call you."
            />
          </Field>
        </SectionCardBody>
      </SectionCard>

      <PremiumFeatureGate
        featureKey="textToSpeech"
        featureName="Voice that calls people"
        description="The lobby screen says the ticket number and where to go, in up to two languages."
      >
        <SectionCard>
          <SectionCardHeader
            icon={<Megaphone strokeWidth={1.75} />}
            title="Voice that calls people"
            description="The lobby screen says who is next and where to go."
            actions={
              <Button type="button" variant="outline" size="sm" loading={playing} onClick={listen}>
                <PlayCircle className="size-3.5" />
                Listen
              </Button>
            }
          />
          <SectionCardBody className="space-y-4">
            <SwitchRow
              label="Call people out loud"
              hint="The TV must have its sound on. If the internet is slow, the TV uses its own voice."
              checked={tts.enabled}
              onChange={(enabled) => setTts({ enabled })}
            >
              {languageAndVoice(
                tts.language,
                tts.voiceId,
                (v, locale) =>
                  setTts({
                    language: locale,
                    voiceId: v?.voiceId,
                    voice: v?.gender ?? tts.voice,
                    template: v?.sampleTemplate ?? tts.template,
                  }),
                (v) => setTts({ voiceId: v?.voiceId, voice: v?.gender ?? tts.voice }),
              )}
              <Script label="What it says" value={tts.template} onChange={(template) => setTts({ template })} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Sound before the voice">
                  <select
                    value={tts.chimeStyle || 'classic'}
                    onChange={(e) => setTts({ chimeStyle: e.target.value as TtsChimeStyle })}
                    className={selectClass}
                  >
                    {CHIMES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Say it">
                  <select
                    value={String(tts.repeatCount || 1)}
                    onChange={(e) => setTts({ repeatCount: e.target.value === '2' ? 2 : 1 })}
                    className={selectClass}
                  >
                    <option value="1">Once</option>
                    <option value="2">Twice</option>
                  </select>
                </Field>
                <Field label="Tone">
                  <select
                    value={tts.emotion || 'friendly'}
                    onChange={(e) => setTts({ emotion: e.target.value as TtsEmotion })}
                    className={selectClass}
                  >
                    {TONES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <details className="rounded-lg border border-border">
                <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-medium text-on-surface">
                  Speed and pitch
                </summary>
                <div className="grid gap-4 border-t border-border p-4 sm:grid-cols-2">
                  <Field label="Speed" hint="Slower is easier to follow in a noisy room.">
                    <input
                      type="range"
                      min={0.75}
                      max={1.3}
                      step={0.05}
                      value={tts.rate ?? 0.95}
                      onChange={(e) => setTts({ rate: Number(e.target.value) })}
                      className="h-10 w-full cursor-pointer accent-primary"
                    />
                  </Field>
                  <Field label="Pitch" hint="Left is lower, right is higher.">
                    <input
                      type="range"
                      min={-8}
                      max={8}
                      step={1}
                      value={tts.pitch ?? 0}
                      onChange={(e) => setTts({ pitch: Number(e.target.value) })}
                      className="h-10 w-full cursor-pointer accent-primary"
                    />
                  </Field>
                  <Field label="Voice comes from" hint="The TV's own voice sounds less natural but needs no internet.">
                    <select
                      value={tts.provider || 'edge-neural'}
                      onChange={(e) => setTts({ provider: e.target.value === 'browser' ? 'browser' : 'edge-neural' })}
                      className={selectClass}
                    >
                      <option value="edge-neural">Qmova, natural voice</option>
                      <option value="browser">The TV itself</option>
                    </select>
                  </Field>
                </div>
              </details>
            </SwitchRow>
            {tts.enabled && (
              <SwitchRow
                label="Say it again in a second language"
                checked={Boolean(tts.bilingualEnabled)}
                onChange={(bilingualEnabled) => {
                  // Start with a language the first voice does not already speak.
                  const other =
                    voices.find((v) => v.locale === tts.secondaryLanguage && v.locale !== tts.language) ??
                    voices.find((v) => v.locale.split('-')[0] !== tts.language.split('-')[0]);
                  setTts({
                    bilingualEnabled,
                    ...(bilingualEnabled && other?.locale !== tts.secondaryLanguage
                      ? {
                          secondaryLanguage: other?.locale,
                          secondaryVoiceId: other?.voiceId,
                          secondaryTemplate: other?.sampleTemplate,
                        }
                      : {}),
                  });
                }}
              >
                {languageAndVoice(
                  tts.secondaryLanguage,
                  tts.secondaryVoiceId,
                  (v, locale) =>
                    setTts({
                      secondaryLanguage: locale,
                      secondaryVoiceId: v?.voiceId,
                      secondaryTemplate: v?.sampleTemplate ?? tts.secondaryTemplate,
                    }),
                  (v) => setTts({ secondaryVoiceId: v?.voiceId }),
                )}
                <Script
                  label="What it says"
                  value={tts.secondaryTemplate || ''}
                  onChange={(secondaryTemplate) => setTts({ secondaryTemplate })}
                />
              </SwitchRow>
            )}
          </SectionCardBody>
          <SectionCardFooter>{saveButton}</SectionCardFooter>
        </SectionCard>
      </PremiumFeatureGate>
    </div>
  );
}
