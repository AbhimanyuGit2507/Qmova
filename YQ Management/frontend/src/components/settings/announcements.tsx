import React, { useState, useMemo } from 'react';
import { PremiumFeatureGate } from '../PremiumFeatureGate';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tvPrivacyModeFor } from '@/lib/tv-privacy';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import {
  Save,
  PlayCircle,
  Megaphone,
  Languages,
  Sparkles,
  Volume2,
  Tv,
  Loader2,
} from 'lucide-react';
import {
  Button,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
  Switch,
  Textarea,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';
import {
  normalizeTtsConfig,
  normalizeTvDisplayConfig,
  type TtsAnnouncementConfig,
  type TtsChimeStyle,
  type TtsEmotion,
  type TvDisplayConfig,
  type TvTheme,
} from '@yq/shared';
import { playAnnouncementSequence } from '@/lib/tts-player';

interface VoiceItem {
  voiceId: string;
  locale: string;
  languageLabel: string;
  name: string;
  gender: 'female' | 'male';
  personality: string;
  sampleTemplate: string;
}

const FALLBACK_VOICES: VoiceItem[] = [
  {
    voiceId: 'en-US-AriaNeural',
    locale: 'en-US',
    languageLabel: 'English (United States)',
    name: 'Aria Neural',
    gender: 'female',
    personality: 'Warm, natural & expressive',
    sampleTemplate: 'Ticket {{token}}, {{name}}, please proceed to {{resource}}.',
  },
  {
    voiceId: 'en-GB-SoniaNeural',
    locale: 'en-GB',
    languageLabel: 'English (United Kingdom)',
    name: 'Sonia Neural',
    gender: 'female',
    personality: 'Polite & articulate',
    sampleTemplate: 'Ticket number {{token}}, {{name}}, kindly proceed to {{resource}}.',
  },
  {
    voiceId: 'hi-IN-SwaraNeural',
    locale: 'hi-IN',
    languageLabel: 'Hindi (India)',
    name: 'Swara Neural',
    gender: 'female',
    personality: 'Natural & polite Hindi',
    sampleTemplate: 'टोकन नंबर {{token}}, {{name}}, कृपया {{resource}} पर जाएं।',
  },
];

const EMOTION_OPTIONS: Array<{ id: TtsEmotion; label: string; hint: string }> = [
  { id: 'friendly', label: 'Friendly', hint: 'Warm & welcoming' },
  { id: 'calm', label: 'Calm', hint: 'Gentle clinic pace' },
  { id: 'professional', label: 'Professional', hint: 'Crisp & formal' },
  { id: 'energetic', label: 'Upbeat', hint: 'Bright retail energy' },
];

const TV_THEME_OPTIONS: Array<{ id: TvTheme; label: string; desc: string; swatch: string }> = [
  { id: 'obsidian', label: 'Dark Obsidian', desc: 'High-contrast OLED lobby display', swatch: 'bg-[#090B10] border-white/20' },
  { id: 'midnight', label: 'Midnight Glass', desc: 'Deep slate gradient with glass cards', swatch: 'bg-gradient-to-br from-slate-900 to-indigo-950 border-indigo-400/30' },
  { id: 'daylight', label: 'Crisp Daylight', desc: 'Clean bright theme for sunlit rooms', swatch: 'bg-slate-50 border-slate-300' },
];

const TEMPLATE_TOKENS = ['{{token}}', '{{name}}', '{{service}}', '{{resource}}', '{{location}}'];

export default function AnnouncementsSettings() {
  const queryClient = useQueryClient();
  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const { data: voicesPayload } = useQuery({
    queryKey: ['tts', 'voices'],
    queryFn: () => fetchApi('/tts/voices'),
    staleTime: 1000 * 60 * 30,
  });

  const voices: VoiceItem[] = useMemo(
    () => (Array.isArray(voicesPayload?.voices) && voicesPayload.voices.length > 0 ? voicesPayload.voices : FALLBACK_VOICES),
    [voicesPayload],
  );

  const locales = useMemo(() => {
    const map = new Map<string, string>();
    voices.forEach((v) => {
      if (!map.has(v.locale)) map.set(v.locale, v.languageLabel);
    });
    return Array.from(map.entries()).map(([locale, label]) => ({ locale, label }));
  }, [voices]);

  const [ttsDraft, setTtsDraft] = useState<TtsAnnouncementConfig | null>(null);
  const [tvDisplayDraft, setTvDisplayDraft] = useState<Required<TvDisplayConfig> | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);

  const tts = useMemo(
    () => ttsDraft ?? normalizeTtsConfig(tenant?.customerExperience?.ttsAnnouncements),
    [ttsDraft, tenant?.customerExperience?.ttsAnnouncements],
  );
  const setTts = (updater: React.SetStateAction<TtsAnnouncementConfig>) => {
    setTtsDraft((prev) => {
      const base = prev ?? normalizeTtsConfig(tenant?.customerExperience?.ttsAnnouncements);
      return typeof updater === 'function' ? updater(base) : updater;
    });
  };

  const tvDisplay = useMemo(
    () => tvDisplayDraft ?? normalizeTvDisplayConfig(tenant?.customerExperience?.tvDisplay),
    [tvDisplayDraft, tenant?.customerExperience?.tvDisplay],
  );
  const setTvDisplay = (updater: React.SetStateAction<Required<TvDisplayConfig>>) => {
    setTvDisplayDraft((prev) => {
      const base = prev ?? normalizeTvDisplayConfig(tenant?.customerExperience?.tvDisplay);
      return typeof updater === 'function' ? updater(base) : updater;
    });
  };

  const primaryVoicesForLocale = useMemo(
    () => voices.filter((v) => v.locale === tts.language),
    [voices, tts.language],
  );

  const secondaryVoicesForLocale = useMemo(
    () => voices.filter((v) => v.locale === (tts.secondaryLanguage || 'hi-IN')),
    [voices, tts.secondaryLanguage],
  );

  const updateMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/tenant/${tenant?.id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Announcement & TV display settings saved');
    },
    onError: () => toast.error('Failed to save settings'),
  });

  const handleSave = () => {
    updateMutation.mutate({
      customerExperience: {
        ...(typeof tenant?.customerExperience === 'object' ? tenant.customerExperience : {}),
        ttsAnnouncements: tts,
        tvDisplay,
      },
    });
  };

  const handlePrimaryLocaleChange = (newLocale: string) => {
    const matching = voices.filter((v) => v.locale === newLocale);
    const chosen = matching[0];
    setTts((prev) => ({
      ...prev,
      language: newLocale,
      voiceId: chosen?.voiceId,
      voice: chosen?.gender || prev.voice,
      template: chosen?.sampleTemplate || prev.template,
    }));
  };

  const handleSecondaryLocaleChange = (newLocale: string) => {
    const matching = voices.filter((v) => v.locale === newLocale);
    const chosen = matching[0];
    setTts((prev) => ({
      ...prev,
      secondaryLanguage: newLocale,
      secondaryVoiceId: chosen?.voiceId,
      secondaryTemplate: chosen?.sampleTemplate || prev.secondaryTemplate,
    }));
  };

  const handleTestAudio = async () => {
    if (isPreviewing) return;
    setIsPreviewing(true);
    try {
      await playAnnouncementSequence(
        tts,
        {
          token: 'A12',
          name: 'Priya Sharma',
          service: 'Priority Consultation',
          resource: 'Counter 4',
          location: 'Main Branch',
        },
        tvPrivacyModeFor(tenant),
        { skipRepeat: true },
      );
    } catch {
      toast.error('Audio playback was blocked or unavailable in this browser.');
    } finally {
      setIsPreviewing(false);
    }
  };

  const insertToken = (token: string) => {
    setTts((prev) => ({
      ...prev,
      template: prev.template.endsWith(' ') ? `${prev.template}${token}` : `${prev.template} ${token}`,
    }));
  };

  return (
    <div className="space-y-6">
      <PremiumFeatureGate
        featureKey="textToSpeech"
        featureName="AI Neural Voice Announcements"
        description="Enhance your waiting room displays with natural multi-lingual neural voice callouts, expressive tones, and bilingual announcements."
      >
        <SectionCard>
          <SectionCardHeader
            icon={<Megaphone strokeWidth={1.75} />}
            title="AI Neural Voice Announcements"
            description="Natural multi-lingual lobby callouts with emotion presets, bilingual support, and instant browser fallback."
            actions={
              <label className="flex items-center gap-2.5 text-xs font-medium text-on-surface cursor-pointer">
                <span>Enable Audio</span>
                <Switch
                  aria-label="Enable TTS Announcements"
                  checked={tts.enabled}
                  onCheckedChange={(checked) => {
                    const next = { ...tts, enabled: checked };
                    setTts(next);
                    updateMutation.mutate({
                      customerExperience: {
                        ...(typeof tenant?.customerExperience === 'object' ? tenant.customerExperience : {}),
                        ttsAnnouncements: next,
                        tvDisplay,
                      },
                    });
                  }}
                />
              </label>
            }
          />

          <SectionCardBody>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : (
              <div
                className={cn(
                  'space-y-6 transition-opacity',
                  !tts.enabled && 'pointer-events-none opacity-50',
                )}
              >
                {/* Voice & Engine */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Field label="Primary Language">
                    <select
                      value={tts.language}
                      onChange={(e) => handlePrimaryLocaleChange(e.target.value)}
                      className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                    >
                      {locales.map((l) => (
                        <option key={l.locale} value={l.locale}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Natural Neural Voice">
                    <select
                      value={tts.voiceId || primaryVoicesForLocale[0]?.voiceId || ''}
                      onChange={(e) => {
                        const v = voices.find((item) => item.voiceId === e.target.value);
                        setTts((prev) => ({
                          ...prev,
                          voiceId: e.target.value,
                          voice: v?.gender || prev.voice,
                        }));
                      }}
                      className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                    >
                      {primaryVoicesForLocale.map((v) => (
                        <option key={v.voiceId} value={v.voiceId}>
                          {v.name} ({v.gender === 'female' ? 'Female' : 'Male'}) — {v.personality}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Voice Engine">
                    <select
                      value={tts.provider || 'edge-neural'}
                      onChange={(e) =>
                        setTts((prev) => ({
                          ...prev,
                          provider: e.target.value === 'browser' ? 'browser' : 'edge-neural',
                        }))
                      }
                      className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                    >
                      <option value="edge-neural">Free Neural Cloud Voice (Recommended)</option>
                      <option value="browser">Device Browser Voice Only</option>
                    </select>
                  </Field>
                </div>

                {/* Emotion & Chime */}
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <Field label="Voice Tone & Emotion">
                    <div className="grid grid-cols-2 gap-2">
                      {EMOTION_OPTIONS.map((opt) => {
                        const active = (tts.emotion || 'friendly') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTts((prev) => ({ ...prev, emotion: opt.id }))}
                            className={cn(
                              'rounded-lg border px-3 py-2 text-left transition-all',
                              active
                                ? 'border-primary bg-primary/10 text-on-surface ring-1 ring-primary/30'
                                : 'border-border bg-surface-container-lowest text-on-surface-variant hover:border-outline',
                            )}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              <Sparkles className="size-3.5 text-primary" />
                              {opt.label}
                            </div>
                            <div className="mt-0.5 text-[11px] opacity-75">{opt.hint}</div>
                          </button>
                        );
                      })}
                    </div>
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Alert Chime">
                      <select
                        value={tts.chimeStyle || 'classic'}
                        onChange={(e) =>
                          setTts((prev) => ({ ...prev, chimeStyle: e.target.value as TtsChimeStyle }))
                        }
                        className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                      >
                        <option value="classic">Classic 3-Note Chime</option>
                        <option value="soft">Soft Clinic Tone</option>
                        <option value="bell">Bright Service Bell</option>
                        <option value="none">No Chime</option>
                      </select>
                    </Field>

                    <Field label="Repeat Per Call">
                      <select
                        value={String(tts.repeatCount || 1)}
                        onChange={(e) =>
                          setTts((prev) => ({
                            ...prev,
                            repeatCount: e.target.value === '2' ? 2 : 1,
                          }))
                        }
                        className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                      >
                        <option value="1">Announce Once</option>
                        <option value="2">Repeat Twice</option>
                      </select>
                    </Field>

                    <Field label={`Speaking Speed (${(tts.rate ?? 0.95).toFixed(2)}x)`}>
                      <input
                        type="range"
                        min={0.75}
                        max={1.3}
                        step={0.05}
                        value={tts.rate ?? 0.95}
                        onChange={(e) =>
                          setTts((prev) => ({ ...prev, rate: parseFloat(e.target.value) }))
                        }
                        className="w-full accent-primary cursor-pointer"
                      />
                    </Field>

                    <Field label={`Pitch (${(tts.pitch ?? 0) >= 0 ? '+' : ''}${tts.pitch ?? 0} Hz)`}>
                      <input
                        type="range"
                        min={-8}
                        max={8}
                        step={1}
                        value={tts.pitch ?? 0}
                        onChange={(e) =>
                          setTts((prev) => ({ ...prev, pitch: parseInt(e.target.value, 10) }))
                        }
                        className="w-full accent-primary cursor-pointer"
                      />
                    </Field>
                  </div>
                </div>

                {/* Primary Template */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-on-surface">
                      Primary Announcement Script
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TEMPLATE_TOKENS.map((tok) => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() => insertToken(tok)}
                          className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-on-surface-variant hover:border-primary hover:text-primary transition-colors"
                        >
                          + {tok}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Textarea
                    value={tts.template}
                    onChange={(e) => setTts((prev) => ({ ...prev, template: e.target.value }))}
                    rows={3}
                    className="font-mono text-[13px]"
                  />
                </div>

                {/* Bilingual Mode */}
                <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Languages className="size-4 text-primary" />
                      <div>
                        <p className="text-xs font-semibold text-on-surface">
                          Bilingual Announcement (Second Language)
                        </p>
                        <p className="text-[11px] text-on-surface-variant">
                          Automatically follow each callout in a second local language.
                        </p>
                      </div>
                    </div>
                    <Switch
                      aria-label="Enable Bilingual Announcements"
                      checked={Boolean(tts.bilingualEnabled)}
                      onCheckedChange={(checked) =>
                        setTts((prev) => ({ ...prev, bilingualEnabled: checked }))
                      }
                    />
                  </div>

                  {tts.bilingualEnabled && (
                    <div className="grid grid-cols-1 gap-4 pt-2 border-t border-border md:grid-cols-2">
                      <div className="space-y-3">
                        <Field label="Secondary Language">
                          <select
                            value={tts.secondaryLanguage || 'hi-IN'}
                            onChange={(e) => handleSecondaryLocaleChange(e.target.value)}
                            className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                          >
                            {locales.map((l) => (
                              <option key={l.locale} value={l.locale}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Secondary Neural Voice">
                          <select
                            value={
                              tts.secondaryVoiceId || secondaryVoicesForLocale[0]?.voiceId || ''
                            }
                            onChange={(e) =>
                              setTts((prev) => ({ ...prev, secondaryVoiceId: e.target.value }))
                            }
                            className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                          >
                            {secondaryVoicesForLocale.map((v) => (
                              <option key={v.voiceId} value={v.voiceId}>
                                {v.name} ({v.gender === 'female' ? 'Female' : 'Male'})
                              </option>
                            ))}
                          </select>
                        </Field>
                      </div>
                      <Field label="Secondary Script">
                        <Textarea
                          value={tts.secondaryTemplate || ''}
                          onChange={(e) =>
                            setTts((prev) => ({ ...prev, secondaryTemplate: e.target.value }))
                          }
                          rows={4}
                          className="font-mono text-[13px]"
                        />
                      </Field>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs text-on-surface-variant">
                    <Volume2 className="size-4 text-primary shrink-0" />
                    <span>
                      Test sample: Ticket <strong>A12</strong> · Customer <strong>Priya Sharma</strong> · <strong>Counter 4</strong>
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleTestAudio}
                    disabled={isPreviewing}
                  >
                    {isPreviewing ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <PlayCircle className="size-3.5" />
                    )}
                    {isPreviewing ? 'Playing...' : 'Test Voice'}
                  </Button>
                </div>
              </div>
            )}
          </SectionCardBody>

          <SectionCardFooter hint="TV displays play neural audio automatically and fall back to device speech if offline.">
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              loading={updateMutation.isPending}
            >
              <Save className="size-3.5" strokeWidth={1.75} />
              Save Announcement Settings
            </Button>
          </SectionCardFooter>
        </SectionCard>
      </PremiumFeatureGate>

      {/* TV Display Appearance & Widgets */}
      <SectionCard>
        <SectionCardHeader
          icon={<Tv strokeWidth={1.75} />}
          title="Lobby TV Theme & Layout"
          description="Customize the visual theme and information widgets shown on Global, Branch, and Queue TV screens."
        />
        <SectionCardBody className="space-y-5">
          <Field label="Display Theme">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {TV_THEME_OPTIONS.map((t) => {
                const selected = tvDisplay.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTvDisplay((prev) => ({ ...prev, theme: t.id }))}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border p-3 text-left transition-all',
                      selected
                        ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
                        : 'border-border bg-surface-container-lowest hover:border-outline',
                    )}
                  >
                    <span className={cn('size-8 shrink-0 rounded-lg border', t.swatch)} />
                    <div>
                      <div className="text-xs font-semibold text-on-surface">{t.label}</div>
                      <div className="text-[11px] text-on-surface-variant">{t.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { key: 'showClock', label: 'Live Clock' },
              { key: 'showQrCode', label: 'QR Join Card' },
              { key: 'showRecentlyServed', label: 'Recently Served' },
              { key: 'showEstimatedWait', label: 'Est. Wait Time' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-xs font-medium text-on-surface cursor-pointer"
              >
                <span>{item.label}</span>
                <Switch
                  checked={Boolean(tvDisplay[item.key as keyof TvDisplayConfig])}
                  onCheckedChange={(checked) =>
                    setTvDisplay((prev) => ({ ...prev, [item.key]: checked }))
                  }
                />
              </label>
            ))}
          </div>

          <Field
            label="Bottom Lobby Ticker Notice (Optional)"
            hint="Displayed along the footer bar of waiting room TVs."
          >
            <Input
              value={tvDisplay.tickerMessage || ''}
              onChange={(e) => setTvDisplay((prev) => ({ ...prev, tickerMessage: e.target.value }))}
              placeholder="e.g. Free Wi-Fi: Guest_Network · Please keep your ticket ready when called."
            />
          </Field>
        </SectionCardBody>
        <SectionCardFooter>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            loading={updateMutation.isPending}
          >
            <Save className="size-3.5" strokeWidth={1.75} />
            Save TV Appearance
          </Button>
        </SectionCardFooter>
      </SectionCard>
    </div>
  );
}
