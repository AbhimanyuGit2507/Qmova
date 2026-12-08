import { TtsService } from './tts.service';
import { formatTtsAnnouncementText, normalizeTtsConfig } from '@yq/shared';

describe('TtsService & shared TTS helpers', () => {
  let service: TtsService;

  beforeEach(() => {
    service = new TtsService();
  });

  it('resolves explicit neural voiceId when valid', () => {
    expect(
      service.resolveVoiceId({
        voiceId: 'hi-IN-SwaraNeural',
        language: 'en-US',
        gender: 'male',
      }),
    ).toBe('hi-IN-SwaraNeural');
  });

  it('falls back by locale and gender when voiceId is omitted', () => {
    expect(service.resolveVoiceId({ language: 'en-GB', gender: 'male' })).toBe(
      'en-GB-RyanNeural',
    );
    expect(
      service.resolveVoiceId({ language: 'fr-CA', gender: 'female' }),
    ).toBe('fr-FR-DeniseNeural');
  });

  it('computes clamped emotion prosody safely', () => {
    expect(
      service.computeProsody({ emotion: 'calm', rate: 0.9, pitch: 0 }),
    ).toEqual({
      rate: 0.81,
      pitch: '-2Hz',
    });
    expect(
      service.computeProsody({ emotion: 'energetic', rate: 2.5, pitch: 50 }),
    ).toEqual({
      rate: 1.45,
      pitch: '+15Hz',
    });
  });

  it('sanitizes angle brackets and caps announcement length', () => {
    const dirty = '<script>alert(1)</script> Ticket   A12   ' + 'x'.repeat(500);
    const clean = service.sanitizeText(dirty);
    expect(clean.includes('<')).toBe(false);
    expect(clean.includes('>')).toBe(false);
    expect(clean.length).toBeLessThanOrEqual(400);
  });

  it('formats templates with single and double braces and respects privacy mode', () => {
    const tpl =
      'Ticket {{token}}, {name}, please proceed to {{resource}} for {service}.';
    expect(
      formatTtsAnnouncementText(
        tpl,
        {
          token: '#A12',
          name: 'Priya Sharma',
          resource: 'Counter 3',
          service: 'Passport Renewal',
        },
        'TICKET_ONLY',
      ),
    ).toBe('Ticket A12, please proceed to Counter 3 for Passport Renewal.');

    expect(
      formatTtsAnnouncementText(
        tpl,
        {
          token: 'A12',
          name: 'Priya Sharma',
          resource: 'Counter 3',
          service: 'Passport Renewal',
        },
        'MASKED_NAME',
      ),
    ).toBe(
      'Ticket A12, Priya, please proceed to Counter 3 for Passport Renewal.',
    );
  });

  it('normalizes legacy ttsAnnouncements config cleanly', () => {
    const normalized = normalizeTtsConfig({
      enabled: true,
      language: 'es-ES',
      voice: 'male',
      template: 'Turno {{token}}',
    });
    expect(normalized.enabled).toBe(true);
    expect(normalized.provider).toBe('edge-neural');
    expect(normalized.emotion).toBe('friendly');
    expect(normalized.language).toBe('es-ES');
    expect(normalized.voice).toBe('male');
  });
});
