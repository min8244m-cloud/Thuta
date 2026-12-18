import type {SpeechSegment, TtsProviderMode} from '../../types/library';
import {isAndroidNativeApp, NaraTts} from './naraBridge';

/**
 * Splits chapter text into natural sentence/clause segments matching
 * Nara's Burmese & English punctuation delimiters while keeping CFI ranges
 * if supplied by the EPUB rendition.
 */
export function splitTextIntoSegments(text: string): SpeechSegment[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  // Split at Burmese full stop (။), English sentence endings, or newlines
  const rawParts = cleaned
    .split(/(?<=[။!?.\n])\s+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const segments: SpeechSegment[] = [];
  let idx = 0;
  for (const part of rawParts) {
    if (part.length <= 220) {
      segments.push({index: idx++, text: part});
    } else {
      // Split overly long sentences at Burmese comma (၊) or comma/semicolon
      const subParts = part.split(/(?<=[၊,;])\s+/).filter(Boolean);
      for (const sub of subParts) {
        if (sub.length <= 220) {
          segments.push({index: idx++, text: sub});
        } else {
          let cursor = 0;
          while (cursor < sub.length) {
            let end = Math.min(sub.length, cursor + 200);
            if (end < sub.length) {
              const spacePos = sub.lastIndexOf(' ', end);
              if (spacePos > cursor + 80) end = spacePos;
            }
            const chunk = sub.slice(cursor, end).trim();
            if (chunk) segments.push({index: idx++, text: chunk});
            cursor = end;
          }
        }
      }
    }
  }
  return segments;
}

export function isWebSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function listWebVoices(): SpeechSynthesisVoice[] {
  if (!isWebSpeechSupported()) return [];
  return window.speechSynthesis.getVoices();
}

export function resolveEffectiveProvider(
  mode: TtsProviderMode,
  installedNaraVoices: string[],
  selectedNaraVoiceId: string,
): 'nara' | 'android-system' | 'web-speech' | 'unavailable' {
  if (isAndroidNativeApp()) {
    if (mode === 'nara') {
      return installedNaraVoices.includes(selectedNaraVoiceId) ? 'nara' : 'android-system';
    }
    if (mode === 'android-system') return 'android-system';
    if (mode === 'web-speech') {
      return isWebSpeechSupported() ? 'web-speech' : 'android-system';
    }
    // auto on Android: prefer Nara if voice is installed, otherwise Android system TTS fallback
    return installedNaraVoices.includes(selectedNaraVoiceId) ? 'nara' : 'android-system';
  }

  // Web browser / PWA
  if (isWebSpeechSupported()) return 'web-speech';
  return 'unavailable';
}

export async function speakSegmentWithWebSpeech(options: {
  text: string;
  voiceURI?: string;
  language?: string;
  speed: number;
  pitch: number;
}): Promise<void> {
  if (!isWebSpeechSupported()) {
    throw new Error('Web Speech API is not supported in this browser.');
  }

  window.speechSynthesis.cancel();

  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(options.text);
    const voices = window.speechSynthesis.getVoices();
    if (options.voiceURI) {
      const matched = voices.find((v) => v.voiceURI === options.voiceURI);
      if (matched) utterance.voice = matched;
    } else if (options.language) {
      const prefix = options.language.split('-')[0].toLowerCase();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === options.language!.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (matched) utterance.voice = matched;
    }
    utterance.lang = options.language || 'en-US';
    utterance.rate = Math.min(2, Math.max(0.5, options.speed));
    utterance.pitch = Math.min(2, Math.max(0.5, options.pitch));

    utterance.onend = () => resolve();
    utterance.onerror = (ev) => {
      if (ev.error === 'interrupted' || ev.error === 'canceled') {
        resolve();
      } else {
        reject(new Error(`Speech synthesis error: ${ev.error}`));
      }
    };

    window.speechSynthesis.speak(utterance);
  });
}

export async function stopAllSpeech(): Promise<void> {
  if (isWebSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
  if (isAndroidNativeApp()) {
    try {
      await NaraTts.stop();
    } catch {
      // ignore if native bridge not initialized
    }
  }
}
