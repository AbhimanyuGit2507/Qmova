import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import type { TtsEmotion } from '@yq/shared';

export interface CuratedVoice {
  voiceId: string;
  locale: string;
  languageLabel: string;
  name: string;
  gender: 'female' | 'male';
  personality: string;
  sampleTemplate: string;
}

export const CURATED_NEURAL_VOICES: CuratedVoice[] = [
  {
    voiceId: 'en-US-AriaNeural',
    locale: 'en-US',
    languageLabel: 'English (United States)',
    name: 'Aria Neural',
    gender: 'female',
    personality: 'Warm, natural & expressive',
    sampleTemplate:
      'Ticket {{token}}, {{name}}, please proceed to {{resource}}.',
  },
  {
    voiceId: 'en-US-AndrewNeural',
    locale: 'en-US',
    languageLabel: 'English (United States)',
    name: 'Andrew Neural',
    gender: 'male',
    personality: 'Confident & welcoming',
    sampleTemplate:
      'Ticket {{token}}, {{name}}, please proceed to {{resource}}.',
  },
  {
    voiceId: 'en-US-JennyNeural',
    locale: 'en-US',
    languageLabel: 'English (United States)',
    name: 'Jenny Neural',
    gender: 'female',
    personality: 'Customer service & polite',
    sampleTemplate:
      'Attention please, ticket {{token}}, {{name}}, is now called at {{resource}}.',
  },
  {
    voiceId: 'en-GB-SoniaNeural',
    locale: 'en-GB',
    languageLabel: 'English (United Kingdom)',
    name: 'Sonia Neural',
    gender: 'female',
    personality: 'Polite & articulate',
    sampleTemplate:
      'Ticket number {{token}}, {{name}}, kindly proceed to {{resource}}.',
  },
  {
    voiceId: 'en-GB-RyanNeural',
    locale: 'en-GB',
    languageLabel: 'English (United Kingdom)',
    name: 'Ryan Neural',
    gender: 'male',
    personality: 'Clear & authoritative',
    sampleTemplate:
      'Ticket number {{token}}, {{name}}, kindly proceed to {{resource}}.',
  },
  {
    voiceId: 'en-IN-NeerjaNeural',
    locale: 'en-IN',
    languageLabel: 'English (India)',
    name: 'Neerja Neural',
    gender: 'female',
    personality: 'Warm & clear Indian English',
    sampleTemplate:
      'Token number {{token}}, {{name}}, please proceed to {{resource}}.',
  },
  {
    voiceId: 'en-IN-PrabhatNeural',
    locale: 'en-IN',
    languageLabel: 'English (India)',
    name: 'Prabhat Neural',
    gender: 'male',
    personality: 'Crisp & formal',
    sampleTemplate:
      'Token number {{token}}, {{name}}, please proceed to {{resource}}.',
  },
  {
    voiceId: 'en-ZA-LeahNeural',
    locale: 'en-ZA',
    languageLabel: 'English (South Africa)',
    name: 'Leah Neural',
    gender: 'female',
    personality: 'Friendly & bright',
    sampleTemplate:
      'Ticket {{token}}, {{name}}, please proceed to {{resource}}.',
  },
  {
    voiceId: 'en-ZA-LukeNeural',
    locale: 'en-ZA',
    languageLabel: 'English (South Africa)',
    name: 'Luke Neural',
    gender: 'male',
    personality: 'Steady & welcoming',
    sampleTemplate:
      'Ticket {{token}}, {{name}}, please proceed to {{resource}}.',
  },
  {
    voiceId: 'hi-IN-SwaraNeural',
    locale: 'hi-IN',
    languageLabel: 'Hindi (India)',
    name: 'Swara Neural',
    gender: 'female',
    personality: 'Natural & polite Hindi',
    sampleTemplate:
      'टोकन नंबर {{token}}, {{name}}, कृपया {{resource}} पर जाएं।',
  },
  {
    voiceId: 'hi-IN-MadhurNeural',
    locale: 'hi-IN',
    languageLabel: 'Hindi (India)',
    name: 'Madhur Neural',
    gender: 'male',
    personality: 'Clear & respectful Hindi',
    sampleTemplate:
      'टोकन नंबर {{token}}, {{name}}, कृपया {{resource}} पर जाएं।',
  },
  {
    voiceId: 'ar-SA-ZariyahNeural',
    locale: 'ar-SA',
    languageLabel: 'Arabic (Saudi Arabia)',
    name: 'Zariyah Neural',
    gender: 'female',
    personality: 'Polite & formal Arabic',
    sampleTemplate:
      'تذكرة رقم {{token}}، {{name}}، يرجى التوجه إلى {{resource}}.',
  },
  {
    voiceId: 'ar-SA-HamedNeural',
    locale: 'ar-SA',
    languageLabel: 'Arabic (Saudi Arabia)',
    name: 'Hamed Neural',
    gender: 'male',
    personality: 'Clear & resonant Arabic',
    sampleTemplate:
      'تذكرة رقم {{token}}، {{name}}، يرجى التوجه إلى {{resource}}.',
  },
  {
    voiceId: 'es-ES-ElviraNeural',
    locale: 'es-ES',
    languageLabel: 'Spanish (Spain)',
    name: 'Elvira Neural',
    gender: 'female',
    personality: 'Warm & articulate',
    sampleTemplate:
      'Turno número {{token}}, {{name}}, por favor pase a {{resource}}.',
  },
  {
    voiceId: 'es-MX-DaliaNeural',
    locale: 'es-MX',
    languageLabel: 'Spanish (Mexico)',
    name: 'Dalia Neural',
    gender: 'female',
    personality: 'Friendly & welcoming',
    sampleTemplate:
      'Turno {{token}}, {{name}}, por favor acuda a {{resource}}.',
  },
  {
    voiceId: 'es-ES-AlvaroNeural',
    locale: 'es-ES',
    languageLabel: 'Spanish (Spain)',
    name: 'Alvaro Neural',
    gender: 'male',
    personality: 'Clear & composed',
    sampleTemplate:
      'Turno número {{token}}, {{name}}, por favor pase a {{resource}}.',
  },
  {
    voiceId: 'fr-FR-DeniseNeural',
    locale: 'fr-FR',
    languageLabel: 'French (France)',
    name: 'Denise Neural',
    gender: 'female',
    personality: 'Natural & courteous',
    sampleTemplate:
      'Numéro {{token}}, {{name}}, veuillez vous présenter à {{resource}}.',
  },
  {
    voiceId: 'fr-FR-HenriNeural',
    locale: 'fr-FR',
    languageLabel: 'French (France)',
    name: 'Henri Neural',
    gender: 'male',
    personality: 'Calm & professional',
    sampleTemplate:
      'Numéro {{token}}, {{name}}, veuillez vous présenter à {{resource}}.',
  },
  {
    voiceId: 'de-DE-KatjaNeural',
    locale: 'de-DE',
    languageLabel: 'German (Germany)',
    name: 'Katja Neural',
    gender: 'female',
    personality: 'Crisp & friendly',
    sampleTemplate:
      'Ticketnummer {{token}}, {{name}}, bitte kommen Sie zu {{resource}}.',
  },
  {
    voiceId: 'de-DE-ConradNeural',
    locale: 'de-DE',
    languageLabel: 'German (Germany)',
    name: 'Conrad Neural',
    gender: 'male',
    personality: 'Clear & steady',
    sampleTemplate:
      'Ticketnummer {{token}}, {{name}}, bitte kommen Sie zu {{resource}}.',
  },
  {
    voiceId: 'pt-BR-FranciscaNeural',
    locale: 'pt-BR',
    languageLabel: 'Portuguese (Brazil)',
    name: 'Francisca Neural',
    gender: 'female',
    personality: 'Warm & natural',
    sampleTemplate:
      'Senha {{token}}, {{name}}, por favor dirija-se a {{resource}}.',
  },
  {
    voiceId: 'pt-BR-AntonioNeural',
    locale: 'pt-BR',
    languageLabel: 'Portuguese (Brazil)',
    name: 'Antonio Neural',
    gender: 'male',
    personality: 'Polite & clear',
    sampleTemplate:
      'Senha {{token}}, {{name}}, por favor dirija-se a {{resource}}.',
  },
  {
    voiceId: 'zh-CN-XiaoxiaoNeural',
    locale: 'zh-CN',
    languageLabel: 'Chinese (Mandarin)',
    name: 'Xiaoxiao Neural',
    gender: 'female',
    personality: 'Warm & friendly',
    sampleTemplate: '请 {{token}} 号 {{name}} 到 {{resource}} 办理。',
  },
  {
    voiceId: 'zh-CN-YunxiNeural',
    locale: 'zh-CN',
    languageLabel: 'Chinese (Mandarin)',
    name: 'Yunxi Neural',
    gender: 'male',
    personality: 'Calm & clear',
    sampleTemplate: '请 {{token}} 号 {{name}} 到 {{resource}} 办理。',
  },
  {
    voiceId: 'ja-JP-NanamiNeural',
    locale: 'ja-JP',
    languageLabel: 'Japanese (Japan)',
    name: 'Nanami Neural',
    gender: 'female',
    personality: 'Polite & gentle',
    sampleTemplate:
      '番号 {{token}} 番の {{name}} 様、{{resource}} へお越しください。',
  },
  {
    voiceId: 'ko-KR-SunHiNeural',
    locale: 'ko-KR',
    languageLabel: 'Korean (South Korea)',
    name: 'Sun-Hi Neural',
    gender: 'female',
    personality: 'Clear & polite',
    sampleTemplate:
      '{{token}}번 {{name}} 고객님, {{resource}}로 오시기 바랍니다.',
  },
  {
    voiceId: 'af-ZA-AdriNeural',
    locale: 'af-ZA',
    languageLabel: 'Afrikaans (South Africa)',
    name: 'Adri Neural',
    gender: 'female',
    personality: 'Friendly & natural',
    sampleTemplate:
      'Kaartjie {{token}}, {{name}}, gaan asseblief na {{resource}}.',
  },
  {
    voiceId: 'zu-ZA-ThandoNeural',
    locale: 'zu-ZA',
    languageLabel: 'isiZulu (South Africa)',
    name: 'Thando Neural',
    gender: 'female',
    personality: 'Warm & clear',
    sampleTemplate:
      'Ithikithi {{token}}, {{name}}, sicela uye ku {{resource}}.',
  },
];

const EMOTION_PROSODY: Record<
  TtsEmotion,
  { rateMultiplier: number; pitchOffsetHz: number }
> = {
  friendly: { rateMultiplier: 1.0, pitchOffsetHz: 2 },
  calm: { rateMultiplier: 0.9, pitchOffsetHz: -2 },
  professional: { rateMultiplier: 0.97, pitchOffsetHz: 0 },
  energetic: { rateMultiplier: 1.06, pitchOffsetHz: 4 },
};

interface CachedAudioEntry {
  buffer: Buffer;
  expiresAt: number;
}

@Injectable()
export class TtsService {
  private readonly logger = new Logger(TtsService.name);
  private readonly audioCache = new Map<string, CachedAudioEntry>();
  private readonly maxCacheEntries = 250;
  private readonly cacheTtlMs = 30 * 60 * 1000;

  getCuratedVoices(): CuratedVoice[] {
    return CURATED_NEURAL_VOICES;
  }

  resolveVoiceId(params: {
    voiceId?: string;
    language?: string;
    gender?: string;
  }): string {
    if (
      params.voiceId &&
      /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z0-9]+Neural$/.test(params.voiceId)
    ) {
      return params.voiceId;
    }

    const locale = params.language || 'en-US';
    const wantGender = params.gender === 'male' ? 'male' : 'female';

    const exact = CURATED_NEURAL_VOICES.find(
      (v) => v.locale === locale && v.gender === wantGender,
    );
    if (exact) return exact.voiceId;

    const sameLocale = CURATED_NEURAL_VOICES.find((v) => v.locale === locale);
    if (sameLocale) return sameLocale.voiceId;

    const langPrefix = locale.split('-')[0];
    const sameLang = CURATED_NEURAL_VOICES.find(
      (v) => v.locale.startsWith(`${langPrefix}-`) && v.gender === wantGender,
    );
    if (sameLang) return sameLang.voiceId;

    const anyLang = CURATED_NEURAL_VOICES.find((v) =>
      v.locale.startsWith(`${langPrefix}-`),
    );
    if (anyLang) return anyLang.voiceId;

    return wantGender === 'male' ? 'en-US-AndrewNeural' : 'en-US-AriaNeural';
  }

  computeProsody(params: { emotion?: string; rate?: number; pitch?: number }): {
    rate: number;
    pitch: string;
  } {
    const emotionKey: TtsEmotion =
      params.emotion && params.emotion in EMOTION_PROSODY
        ? (params.emotion as TtsEmotion)
        : 'friendly';
    const preset = EMOTION_PROSODY[emotionKey];

    const baseRate =
      typeof params.rate === 'number' && Number.isFinite(params.rate)
        ? Math.min(1.4, Math.max(0.7, params.rate))
        : 0.95;
    const effectiveRate = Number(
      Math.min(1.45, Math.max(0.65, baseRate * preset.rateMultiplier)).toFixed(
        2,
      ),
    );

    const basePitch =
      typeof params.pitch === 'number' && Number.isFinite(params.pitch)
        ? Math.min(12, Math.max(-12, Math.round(params.pitch)))
        : 0;
    const effectivePitch = Math.min(
      15,
      Math.max(-15, basePitch + preset.pitchOffsetHz),
    );

    return {
      rate: effectiveRate,
      pitch: `${effectivePitch >= 0 ? '+' : ''}${effectivePitch}Hz`,
    };
  }

  sanitizeText(rawText: string): string {
    return rawText
      .replace(/[<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 400);
  }

  async synthesizeMp3(params: {
    text: string;
    voiceId?: string;
    language?: string;
    gender?: string;
    emotion?: string;
    rate?: number;
    pitch?: number;
  }): Promise<Buffer> {
    const cleanText = this.sanitizeText(params.text);
    if (!cleanText) {
      throw new ServiceUnavailableException('Empty announcement text');
    }

    const voiceId = this.resolveVoiceId({
      voiceId: params.voiceId,
      language: params.language,
      gender: params.gender,
    });
    const prosody = this.computeProsody({
      emotion: params.emotion,
      rate: params.rate,
      pitch: params.pitch,
    });

    const cacheKey = `${voiceId}|${prosody.rate}|${prosody.pitch}|${cleanText}`;
    const now = Date.now();
    const cached = this.audioCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.buffer;
    }

    const tts = new MsEdgeTTS();
    try {
      await Promise.race([
        tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('TTS metadata timeout')), 5000),
        ),
      ]);

      const buffer = await new Promise<Buffer>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('TTS stream timeout'));
        }, 7000);

        const { audioStream } = tts.toStream(cleanText, {
          rate: prosody.rate,
          pitch: prosody.pitch,
        });

        const chunks: Buffer[] = [];
        audioStream.on('data', (chunk: Buffer) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        audioStream.on('end', () => {
          clearTimeout(timeout);
          resolve(Buffer.concat(chunks));
        });
        audioStream.on('error', (err: Error) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      if (!buffer.length) {
        throw new Error('Empty audio stream received');
      }

      if (this.audioCache.size >= this.maxCacheEntries) {
        const oldestKey = this.audioCache.keys().next().value;
        if (oldestKey) this.audioCache.delete(oldestKey);
      }
      this.audioCache.set(cacheKey, {
        buffer,
        expiresAt: now + this.cacheTtlMs,
      });

      return buffer;
    } catch (err) {
      this.logger.warn(
        `Neural TTS synthesis failed for voice=${voiceId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new ServiceUnavailableException(
        'Neural TTS temporarily unavailable; use browser fallback',
      );
    } finally {
      try {
        tts.close();
      } catch {
        // ignore close errors
      }
    }
  }
}
