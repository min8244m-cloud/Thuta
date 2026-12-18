import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {isAndroidNativeApp, NaraTts} from '../services/tts/naraBridge';
import {
  isWebSpeechSupported,
  listWebVoices,
  resolveEffectiveProvider,
  speakSegmentWithWebSpeech,
  splitTextIntoSegments,
  stopAllSpeech,
} from '../services/tts/ttsService';
import type {
  NaraDownloadProgress,
  SleepTimerMode,
  SpeechSegment,
} from '../types/library';
import {useApp} from './AppContext';

export interface ActiveAudioTrack {
  bookId: string;
  bookTitle: string;
  chapterTitle: string;
  chapterHref: string;
  segments: SpeechSegment[];
}

interface AudioContextValue {
  track: ActiveAudioTrack | null;
  currentIndex: number;
  currentSegment: SpeechSegment | null;
  isPlaying: boolean;
  isPaused: boolean;
  isSynthesizing: boolean;
  audioError: string | null;
  playerExpanded: boolean;
  setPlayerExpanded: (expanded: boolean) => void;
  effectiveProvider: 'nara' | 'android-system' | 'web-speech' | 'unavailable';
  webVoices: SpeechSynthesisVoice[];
  installedNaraVoices: string[];
  naraStorageBytes: number;
  downloadProgress: Record<string, NaraDownloadProgress>;
  refreshNaraStatus: () => Promise<void>;
  downloadNaraVoice: (voiceId: string) => Promise<void>;
  deleteNaraVoice: (voiceId: string) => Promise<void>;
  startNarration: (options: {
    bookId: string;
    bookTitle: string;
    chapterTitle: string;
    chapterHref: string;
    segments: SpeechSegment[];
    startIndex?: number;
  }) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  stopNarration: () => Promise<void>;
  dismissNarration: () => Promise<void>;
  nextSegment: () => Promise<void>;
  prevSegment: () => Promise<void>;
  jumpToSegment: (index: number) => Promise<void>;
  sleepMode: SleepTimerMode;
  sleepSecondsLeft: number;
  setSleepMinutes: (minutes: number) => void;
  setSleepEndOfChapter: () => void;
  cancelSleepTimer: () => void;
  registerChapterAdvanceHandler: (fn: (() => Promise<boolean>) | null) => void;
  getSavedAudioIndex: (bookId: string, chapterHref: string) => number;
}

const AudioContext = createContext<AudioContextValue | null>(null);

export const AudioProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {settings, pushToast} = useApp();

  const [track, setTrack] = useState<ActiveAudioTrack | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [playerExpanded, setPlayerExpanded] = useState(false);

  const [webVoices, setWebVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [installedNaraVoices, setInstalledNaraVoices] = useState<string[]>([]);
  const [naraStorageBytes, setNaraStorageBytes] = useState(0);
  const [downloadProgress, setDownloadProgress] = useState<Record<string, NaraDownloadProgress>>({});

  const [sleepMode, setSleepMode] = useState<SleepTimerMode>('off');
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState(0);

  const playGenerationRef = useRef(0);
  const trackRef = useRef<ActiveAudioTrack | null>(null);
  const isPausedRef = useRef(false);
  const sleepModeRef = useRef<SleepTimerMode>('off');
  const chapterAdvanceRef = useRef<(() => Promise<boolean>) | null>(null);

  trackRef.current = track;
  isPausedRef.current = isPaused;
  sleepModeRef.current = sleepMode;

  const effectiveProvider = resolveEffectiveProvider(
    settings.tts.providerMode,
    installedNaraVoices,
    settings.tts.naraVoiceId,
  );

  // Sync Web Speech voices
  useEffect(() => {
    if (!isWebSpeechSupported()) return;
    const sync = () => setWebVoices(listWebVoices());
    sync();
    window.speechSynthesis.addEventListener('voiceschanged', sync);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', sync);
  }, []);

  const refreshNaraStatus = useCallback(async () => {
    if (!isAndroidNativeApp()) return;
    try {
      const res = await NaraTts.getInstalledVoices();
      setInstalledNaraVoices(res.voices || []);
      setNaraStorageBytes(res.storageUsedBytes || 0);
    } catch {
      // ignore on web or before plugin registration
    }
  }, []);

  // Attach Android Nara listeners
  useEffect(() => {
    if (!isAndroidNativeApp()) return;
    refreshNaraStatus();

    const subPromise = NaraTts.addListener('downloadProgress', (data) => {
      setDownloadProgress((prev) => ({
        ...prev,
        [data.voiceId]: data,
      }));
      if (data.stage === 'ready') {
        refreshNaraStatus();
      }
    });

    const errPromise = NaraTts.addListener('playbackError', (data) => {
      setAudioError(data.message);
      setIsPlaying(false);
      setIsSynthesizing(false);
    });

    return () => {
      subPromise.then((h) => h.remove()).catch(() => {});
      errPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [refreshNaraStatus]);

  const downloadNaraVoice = useCallback(
    async (voiceId: string) => {
      if (!isAndroidNativeApp()) {
        pushToast(
          'info',
          'Voice model packs (181 MB) download inside the Android APK. Web browsers use Web Speech API.',
        );
        return;
      }
      setDownloadProgress((prev) => ({
        ...prev,
        [voiceId]: {voiceId, file: 'encoder.onnx', done: 0, total: 1, stage: 'downloading'},
      }));
      try {
        await NaraTts.downloadVoice({voiceId});
        await refreshNaraStatus();
        setDownloadProgress((prev) => ({
          ...prev,
          [voiceId]: {voiceId, file: 'voice.json', done: 1, total: 1, stage: 'ready'},
        }));
        pushToast('success', `Nara voice "${voiceId}" downloaded and SHA-256 verified.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Download failed';
        setDownloadProgress((prev) => ({
          ...prev,
          [voiceId]: {voiceId, file: '', done: 0, total: 1, stage: 'error', message: msg},
        }));
        pushToast('error', msg);
      }
    },
    [pushToast, refreshNaraStatus],
  );

  const deleteNaraVoice = useCallback(
    async (voiceId: string) => {
      if (!isAndroidNativeApp()) return;
      await NaraTts.deleteVoice({voiceId});
      await refreshNaraStatus();
      setDownloadProgress((prev) => {
        const next = {...prev};
        delete next[voiceId];
        return next;
      });
      pushToast('info', `Deleted voice pack "${voiceId}".`);
    },
    [pushToast, refreshNaraStatus],
  );

  const saveAudioPosition = useCallback((bookId: string, chapterHref: string, idx: number) => {
    try {
      localStorage.setItem(
        `thuta_audio_pos_${bookId}`,
        JSON.stringify({chapterHref, idx, updatedAt: Date.now()}),
      );
    } catch {
      // ignore localStorage quota
    }
  }, []);

  const getSavedAudioIndex = useCallback((bookId: string, chapterHref: string): number => {
    try {
      const raw = localStorage.getItem(`thuta_audio_pos_${bookId}`);
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as {chapterHref?: string; idx?: number};
      if (parsed.chapterHref === chapterHref && typeof parsed.idx === 'number') {
        return Math.max(0, parsed.idx);
      }
    } catch {
      // ignore
    }
    return 0;
  }, []);

  const stopNarration = useCallback(async () => {
    playGenerationRef.current += 1;
    setIsPlaying(false);
    setIsPaused(false);
    setIsSynthesizing(false);
    await stopAllSpeech();
  }, []);

  // Close the player completely: stop speech AND clear the track so the
  // mini-player unmounts (stopNarration alone kept the track, so the
  // player could never be dismissed).
  const dismissNarration = useCallback(async () => {
    await stopNarration();
    setTrack(null);
    setPlayerExpanded(false);
    setCurrentIndex(0);
    setAudioError(null);
  }, [stopNarration]);

  const speakLoop = useCallback(
    async (activeTrack: ActiveAudioTrack, startIdx: number, gen: number) => {
      let idx = startIdx;
      while (idx < activeTrack.segments.length) {
        if (playGenerationRef.current !== gen) return;
        const seg = activeTrack.segments[idx];
        setCurrentIndex(idx);
        saveAudioPosition(activeTrack.bookId, activeTrack.chapterHref, idx);
        setAudioError(null);

        try {
          if (isAndroidNativeApp()) {
            const useSystem =
              settings.tts.providerMode === 'android-system' ||
              !installedNaraVoices.includes(settings.tts.naraVoiceId);
            setIsSynthesizing(!useSystem);
            if (!useSystem) {
              await NaraTts.initialize({voiceId: settings.tts.naraVoiceId});
            }
            const res = await NaraTts.speak({
              text: seg.text,
              voiceId: settings.tts.naraVoiceId,
              speed: settings.tts.speed,
              useSystemFallback: useSystem,
              language: settings.tts.language,
              pitch: settings.tts.pitch,
            });
            setIsSynthesizing(false);
            // Wait until native playback finishes (or generation changes)
            await new Promise<void>((resolve) => {
              let settled = false;
              const done = () => {
                if (!settled) {
                  settled = true;
                  resolve();
                }
              };
              const listenerPromise = NaraTts.addListener('playbackComplete', () => {
                listenerPromise.then((h) => h.remove()).catch(() => {});
                done();
              });
              // Safety fallback timeout based on duration
              const safetyMs = Math.max(2500, (res.durationMs || 8000) + 1500);
              const timer = window.setTimeout(() => {
                listenerPromise.then((h) => h.remove()).catch(() => {});
                done();
              }, safetyMs);
              const checkInterval = window.setInterval(() => {
                if (playGenerationRef.current !== gen) {
                  window.clearInterval(checkInterval);
                  window.clearTimeout(timer);
                  listenerPromise.then((h) => h.remove()).catch(() => {});
                  done();
                }
              }, 150);
            });
          } else {
            await speakSegmentWithWebSpeech({
              text: seg.text,
              voiceURI: settings.tts.webVoiceURI || undefined,
              language: settings.tts.language,
              speed: settings.tts.speed,
              pitch: settings.tts.pitch,
            });
          }
        } catch (err) {
          if (playGenerationRef.current !== gen) return;
          const msg = err instanceof Error ? err.message : 'TTS playback error';
          setAudioError(msg);
          setIsPlaying(false);
          setIsSynthesizing(false);
          return;
        }

        // Wait while paused
        while (isPausedRef.current && playGenerationRef.current === gen) {
          await new Promise((r) => setTimeout(r, 150));
        }

        if (playGenerationRef.current !== gen) return;
        idx++;
      }

      // Chapter finished
      if (playGenerationRef.current !== gen) return;
      if (sleepModeRef.current === 'end-of-chapter') {
        setSleepMode('off');
        setSleepSecondsLeft(0);
        setIsPlaying(false);
        setIsPaused(false);
        pushToast('info', 'Sleep timer stopped playback at end of chapter.');
        return;
      }

      if (settings.tts.autoAdvanceChapter && chapterAdvanceRef.current) {
        const moved = await chapterAdvanceRef.current();
        if (moved) return;
      }

      setIsPlaying(false);
      setIsPaused(false);
    },
    [
      installedNaraVoices,
      pushToast,
      saveAudioPosition,
      settings.tts.autoAdvanceChapter,
      settings.tts.language,
      settings.tts.naraVoiceId,
      settings.tts.pitch,
      settings.tts.providerMode,
      settings.tts.speed,
      settings.tts.webVoiceURI,
    ],
  );

  const startNarration = useCallback(
    async (options: {
      bookId: string;
      bookTitle: string;
      chapterTitle: string;
      chapterHref: string;
      segments: SpeechSegment[];
      startIndex?: number;
    }) => {
      const normalizedSegments =
        options.segments.length > 0
          ? options.segments
          : splitTextIntoSegments(options.chapterTitle);
      if (normalizedSegments.length === 0) {
        pushToast('error', 'No readable text found in this chapter.');
        return;
      }

      await stopNarration();
      const newTrack: ActiveAudioTrack = {
        bookId: options.bookId,
        bookTitle: options.bookTitle,
        chapterTitle: options.chapterTitle,
        chapterHref: options.chapterHref,
        segments: normalizedSegments,
      };
      const startIdx = Math.min(
        Math.max(0, options.startIndex ?? getSavedAudioIndex(options.bookId, options.chapterHref)),
        normalizedSegments.length - 1,
      );

      setTrack(newTrack);
      setCurrentIndex(startIdx);
      setIsPlaying(true);
      setIsPaused(false);
      setAudioError(null);

      const gen = playGenerationRef.current + 1;
      playGenerationRef.current = gen;
      void speakLoop(newTrack, startIdx, gen);
    },
    [getSavedAudioIndex, pushToast, speakLoop, stopNarration],
  );

  const togglePlayPause = useCallback(async () => {
    if (!trackRef.current) return;
    if (!isPlaying && !isPaused) {
      setIsPlaying(true);
      setIsPaused(false);
      const gen = playGenerationRef.current + 1;
      playGenerationRef.current = gen;
      void speakLoop(trackRef.current, currentIndex, gen);
      return;
    }

    if (isPaused) {
      setIsPaused(false);
      setIsPlaying(true);
      if (isAndroidNativeApp()) {
        await NaraTts.resume().catch(() => {});
      } else if (isWebSpeechSupported()) {
        window.speechSynthesis.resume();
      }
    } else {
      setIsPaused(true);
      setIsPlaying(false);
      if (isAndroidNativeApp()) {
        await NaraTts.pause().catch(() => {});
      } else if (isWebSpeechSupported()) {
        window.speechSynthesis.pause();
      }
    }
  }, [currentIndex, isPaused, isPlaying, speakLoop]);

  const jumpToSegment = useCallback(
    async (index: number) => {
      const active = trackRef.current;
      if (!active) return;
      const clamped = Math.min(Math.max(0, index), active.segments.length - 1);
      await stopNarration();
      setCurrentIndex(clamped);
      setIsPlaying(true);
      setIsPaused(false);
      const gen = playGenerationRef.current + 1;
      playGenerationRef.current = gen;
      void speakLoop(active, clamped, gen);
    },
    [speakLoop, stopNarration],
  );

  const nextSegment = useCallback(async () => {
    if (!trackRef.current) return;
    if (currentIndex + 1 < trackRef.current.segments.length) {
      await jumpToSegment(currentIndex + 1);
    }
  }, [currentIndex, jumpToSegment]);

  const prevSegment = useCallback(async () => {
    if (!trackRef.current) return;
    await jumpToSegment(Math.max(0, currentIndex - 1));
  }, [currentIndex, jumpToSegment]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepMode !== 'minutes' || sleepSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev <= 1) {
          setSleepMode('off');
          void stopNarration();
          pushToast('info', 'Sleep timer finished — playback stopped.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pushToast, sleepMode, sleepSecondsLeft, stopNarration]);

  const setSleepMinutes = useCallback((minutes: number) => {
    const safeMin = Math.max(1, Math.min(240, Math.round(minutes)));
    setSleepMode('minutes');
    setSleepSecondsLeft(safeMin * 60);
  }, []);

  const setSleepEndOfChapter = useCallback(() => {
    setSleepMode('end-of-chapter');
    setSleepSecondsLeft(0);
  }, []);

  const cancelSleepTimer = useCallback(() => {
    setSleepMode('off');
    setSleepSecondsLeft(0);
  }, []);

  const registerChapterAdvanceHandler = useCallback((fn: (() => Promise<boolean>) | null) => {
    chapterAdvanceRef.current = fn;
  }, []);

  const currentSegment =
    track && track.segments[currentIndex] ? track.segments[currentIndex] : null;

  return (
    <AudioContext.Provider
      value={{
        track,
        currentIndex,
        currentSegment,
        isPlaying,
        isPaused,
        isSynthesizing,
        audioError,
        playerExpanded,
        setPlayerExpanded,
        effectiveProvider,
        webVoices,
        installedNaraVoices,
        naraStorageBytes,
        downloadProgress,
        refreshNaraStatus,
        downloadNaraVoice,
        deleteNaraVoice,
        startNarration,
        togglePlayPause,
        stopNarration,
        dismissNarration,
        nextSegment,
        prevSegment,
        jumpToSegment,
        sleepMode,
        sleepSecondsLeft,
        setSleepMinutes,
        setSleepEndOfChapter,
        cancelSleepTimer,
        registerChapterAdvanceHandler,
        getSavedAudioIndex,
      }}
    >
      {children}
    </AudioContext.Provider>
  );
};

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error('useAudio must be used inside AudioProvider');
  return ctx;
}
