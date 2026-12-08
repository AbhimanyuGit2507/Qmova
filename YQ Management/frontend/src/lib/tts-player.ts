import type { TtsAnnouncementConfig, TtsChimeStyle } from '@yq/shared';
import { formatTtsAnnouncementText } from '@yq/shared';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export function playChimeSound(style: TtsChimeStyle = 'classic'): Promise<void> {
  if (style === 'none' || typeof window === 'undefined') {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        resolve();
        return;
      }

      const ctx = new AudioCtx();
      const presets: Record<Exclude<TtsChimeStyle, 'none'>, Array<{ freq: number; delay: number; dur: number; gain: number }>> = {
        classic: [
          { freq: 523.25, delay: 0, dur: 0.45, gain: 0.22 },
          { freq: 659.25, delay: 0.14, dur: 0.55, gain: 0.22 },
          { freq: 783.99, delay: 0.28, dur: 0.75, gain: 0.2 },
        ],
        soft: [
          { freq: 440, delay: 0, dur: 0.5, gain: 0.14 },
          { freq: 554.37, delay: 0.18, dur: 0.7, gain: 0.14 },
        ],
        bell: [
          { freq: 880, delay: 0, dur: 0.65, gain: 0.2 },
          { freq: 1318.51, delay: 0.16, dur: 0.85, gain: 0.16 },
        ],
      };

      const notes = presets[style] || presets.classic;
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, ctx.currentTime + n.delay);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + n.delay);
        gain.gain.linearRampToValueAtTime(n.gain, ctx.currentTime + n.delay + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + n.delay + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + n.delay);
        osc.stop(ctx.currentTime + n.delay + n.dur + 0.05);
      });

      const totalMs = Math.max(...notes.map((n) => (n.delay + n.dur) * 1000)) + 80;
      setTimeout(() => {
        ctx.close().catch(() => {});
        resolve();
      }, totalMs);
    } catch {
      resolve();
    }
  });
}

function speakBrowserFallback(
  text: string,
  language: string,
  rate: number,
  gender: 'female' | 'male',
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
      resolve();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language || 'en-US';
      utterance.rate = rate || 0.95;

      const voices = window.speechSynthesis.getVoices();
      const langPrefix = (language || 'en-US').split('-')[0];
      const candidates = voices.filter((v) => v.lang.startsWith(langPrefix));
      const pool = candidates.length > 0 ? candidates : voices;
      if (pool.length > 0) {
        const preferred =
          pool.find((v) =>
            gender === 'female'
              ? /female|aria|jenny|samantha|sonia|zira|google.*female/i.test(v.name)
              : /male|andrew|guy|david|daniel|ryan|google.*male/i.test(v.name),
          ) || pool[0];
        utterance.voice = preferred;
      }

      const timeout = setTimeout(resolve, 12000);
      utterance.onend = () => {
        clearTimeout(timeout);
        resolve();
      };
      utterance.onerror = () => {
        clearTimeout(timeout);
        resolve();
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

async function playSingleSpeechSegment(params: {
  text: string;
  provider: 'edge-neural' | 'browser';
  language: string;
  voiceId?: string;
  gender: 'female' | 'male';
  emotion?: string;
  rate?: number;
  pitch?: number;
}): Promise<void> {
  if (!params.text.trim()) return;

  if (params.provider === 'browser') {
    await speakBrowserFallback(params.text, params.language, params.rate ?? 0.95, params.gender);
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    const qs = new URLSearchParams({
      text: params.text,
      language: params.language,
      gender: params.gender,
      emotion: params.emotion || 'friendly',
      rate: String(params.rate ?? 0.95),
      pitch: String(params.pitch ?? 0),
    });
    if (params.voiceId) qs.set('voiceId', params.voiceId);

    const res = await fetch(`${API_BASE}/tts/announce?${qs.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`TTS HTTP ${res.status}`);
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);

    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(url);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Audio element error'));
      };
      audio.play().catch((err) => {
        URL.revokeObjectURL(url);
        reject(err);
      });
    });
  } catch {
    await speakBrowserFallback(
      params.text,
      params.language,
      params.rate ?? 0.95,
      params.gender,
    );
  }
}

export async function playAnnouncementSequence(
  config: TtsAnnouncementConfig,
  vars: {
    token?: string;
    name?: string;
    service?: string;
    resource?: string;
    location?: string;
  },
  privacyMode: 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY' | string = 'FULL_NAME',
  options?: { skipRepeat?: boolean },
): Promise<void> {
  const provider = config.provider === 'browser' ? 'browser' : 'edge-neural';
  const repeats = options?.skipRepeat ? 1 : config.repeatCount === 2 ? 2 : 1;

  for (let i = 0; i < repeats; i++) {
    if (i === 0) {
      await playChimeSound(config.chimeStyle || 'classic');
    } else {
      await new Promise((r) => setTimeout(r, 700));
    }

    const primaryText = formatTtsAnnouncementText(config.template, vars, privacyMode);
    await playSingleSpeechSegment({
      text: primaryText,
      provider,
      language: config.language,
      voiceId: config.voiceId,
      gender: config.voice,
      emotion: config.emotion,
      rate: config.rate,
      pitch: config.pitch,
    });

    if (config.bilingualEnabled && config.secondaryLanguage && config.secondaryTemplate) {
      await new Promise((r) => setTimeout(r, 350));
      const secondaryText = formatTtsAnnouncementText(
        config.secondaryTemplate,
        vars,
        privacyMode,
      );
      await playSingleSpeechSegment({
        text: secondaryText,
        provider,
        language: config.secondaryLanguage,
        voiceId: config.secondaryVoiceId,
        gender: config.voice,
        emotion: config.emotion,
        rate: config.rate,
        pitch: config.pitch,
      });
    }
  }
}

