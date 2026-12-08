import React, { useState, useEffect } from 'react';
import { PremiumFeatureGate } from '../PremiumFeatureGate';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import { Save, PlayCircle, Megaphone } from 'lucide-react';
import {
  Button,
  Field,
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

export default function AnnouncementsSettings() {
  const queryClient = useQueryClient();
  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const [enabled, setEnabled] = useState(false);
  const [config, setConfig] = useState({
    language: 'en-US',
    voice: 'female',
    template: 'Ticket number {{token}}, please proceed to {{resource}}',
  });

  useEffect(() => {
    if (tenant?.customerExperience?.ttsAnnouncements) {
      const tts = tenant.customerExperience.ttsAnnouncements;
      setEnabled(tts.enabled ?? false);
      setConfig({
        language: tts.language || 'en-US',
        voice: tts.voice || 'female',
        template: tts.template || 'Ticket number {{token}}, please proceed to {{resource}}',
      });
    }
  }, [tenant]);

  const updateMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/tenant/${tenant?.id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Announcement settings saved successfully');
    },
    onError: () => toast.error('Failed to save settings'),
  });

  const handleSave = () => {
    updateMutation.mutate({
      customerExperience: {
        ...(tenant?.customerExperience || {}),
        ttsAnnouncements: {
          enabled,
          ...config,
        },
      },
    });
  };

  const handleTestAudio = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const text = config.template
        .replace('{{token}}', 'A 1 2')
        .replace('{{resource}}', 'Counter 4');
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = config.language;

      const voices = window.speechSynthesis.getVoices();
      const targetVoices = voices.filter((v) => v.lang.startsWith(config.language.split('-')[0]));
      if (targetVoices.length > 0) {
        utterance.voice = targetVoices[0];
      }

      window.speechSynthesis.speak(utterance);
    } else {
      toast.error('Text-to-Speech is not supported in this browser.');
    }
  };

  return (
    <PremiumFeatureGate
      featureKey="textToSpeech"
      featureName="Audio Announcements"
      description="Enhance your waiting room displays with automated Text-to-Speech callouts when it's a customer's turn."
    >
      <SectionCard>
        <SectionCardHeader
          icon={<Megaphone strokeWidth={1.75} />}
          title="Public Announcements"
          description="Configure automated audio callouts for lobby and TV display screens."
          actions={
            <label className="flex items-center gap-2.5 text-xs font-medium text-on-surface cursor-pointer">
              <span>Enable TTS</span>
              <Switch
                aria-label="Enable TTS Announcements"
                checked={enabled}
                onCheckedChange={(checked) => {
                  setEnabled(checked);
                  updateMutation.mutate({
                    customerExperience: {
                      ...(typeof tenant?.customerExperience === 'object' ? tenant.customerExperience : {}),
                      ttsAnnouncements: {
                        enabled: checked,
                        ...config,
                      },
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
                'grid grid-cols-1 gap-5 transition-opacity md:grid-cols-2',
                !enabled && 'pointer-events-none opacity-50',
              )}
            >
              <div className="space-y-4">
                <Field label="Language & Accent">
                  <select
                    value={config.language}
                    onChange={(e) => setConfig({ ...config, language: e.target.value })}
                    className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                  >
                    <option value="en-US">English (United States)</option>
                    <option value="en-GB">English (United Kingdom)</option>
                    <option value="en-ZA">English (South Africa)</option>
                    <option value="es-ES">Spanish (Spain)</option>
                    <option value="fr-FR">French (France)</option>
                  </select>
                </Field>

                <Field label="Voice Type">
                  <select
                    value={config.voice}
                    onChange={(e) => setConfig({ ...config, voice: e.target.value })}
                    className={cn(fieldBase, 'h-9 cursor-pointer py-1.5')}
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                  </select>
                </Field>
              </div>

              <div className="space-y-2">
                <Field
                  label="Announcement Template"
                  hint="Available variables: {{token}}, {{resource}}"
                >
                  <Textarea
                    value={config.template}
                    onChange={(e) => setConfig({ ...config, template: e.target.value })}
                    rows={4}
                    className="font-mono text-[13px]"
                  />
                </Field>
                <div className="flex justify-end">
                  <Button type="button" variant="ghost" size="sm" onClick={handleTestAudio}>
                    <PlayCircle className="size-3.5" strokeWidth={1.75} />
                    Preview Voice
                  </Button>
                </div>
              </div>
            </div>
          )}
        </SectionCardBody>

        <SectionCardFooter hint="TV screens automatically play announcements when a ticket is called.">
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            loading={updateMutation.isPending}
          >
            <Save className="size-3.5" strokeWidth={1.75} />
            Save Changes
          </Button>
        </SectionCardFooter>
      </SectionCard>
    </PremiumFeatureGate>
  );
}
