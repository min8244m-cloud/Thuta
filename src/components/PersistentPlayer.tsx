import React, {useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {useAudio} from '../context/AudioContext';
import {NARA_VOICE_CATALOG} from '../services/tts/naraCatalog';
import {isAndroidNativeApp} from '../services/tts/naraBridge';

const SLEEP_PRESETS = [5, 10, 15, 20, 30, 45, 60];

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PersistentPlayer: React.FC<{insideReader?: boolean}> = ({insideReader = false}) => {
  const {t, settings, updateSettings, books} = useApp();
  const {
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
    togglePlayPause,
    stopNarration,
    nextSegment,
    prevSegment,
    sleepMode,
    sleepSecondsLeft,
    setSleepMinutes,
    setSleepEndOfChapter,
    cancelSleepTimer,
  } = useAudio();

  const [customMinutes, setCustomMinutes] = useState('25');
  const [dragX, setDragX] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const dismissPlayer = () => { setDragX(0); void stopNarration(); };

  if (!track) return null;

  const book = books.find((b) => b.id === track.bookId);
  const totalSegments = track.segments.length || 1;
  const pct = Math.round(((currentIndex + 1) / totalSegments) * 100);

  return (
    <>
      {/* Persistent Mini-Player */}
      <div
        onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
        onTouchMove={(e) => { if (touchStartX.current !== null) setDragX(e.touches[0].clientX - touchStartX.current); }}
        onTouchEnd={() => { if (Math.abs(dragX) > 80) dismissPlayer(); else setDragX(0); touchStartX.current = null; }}
        style={{transform: `translateX(${dragX}px)`, opacity: Math.max(0.35, 1 - Math.abs(dragX) / 220)}}
        className={`fixed left-0 right-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md touch-pan-y ${
          insideReader ? 'bottom-0 pb-safe' : 'bottom-[calc(64px+max(0.5rem,env(safe-area-inset-bottom)))] lg:bottom-0 lg:left-64'
        }`}
      >
        {/* Thin progress line */}
        <div className="h-0.5 w-full bg-[var(--bg-surface-muted)]">
          <div
            className="h-full bg-[var(--accent-emerald)] transition-all"
            style={{width: `${pct}%`}}
          />
        </div>

        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => setPlayerExpanded(true)}
            className="flex flex-1 min-w-0 items-center gap-3 text-left min-h-[44px]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]">
              <Volume2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{track.bookTitle}</p>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {isSynthesizing
                  ? 'Synthesizing...'
                  : `${track.chapterTitle} · ${currentIndex + 1}/${totalSegments}`}
                {sleepMode === 'minutes' && ` · ${formatCountdown(sleepSecondsLeft)}`}
                {sleepMode === 'end-of-chapter' && ` · ${t.audio.endOfChapter}`}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void prevSegment()}
              aria-label={t.audio.prevSentence}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)]"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? t.audio.pause : t.audio.play}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[var(--accent-emerald)] text-white hover:bg-[var(--accent-emerald-hover)]"
            >
              {isPlaying && !isPaused ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void nextSegment()}
              aria-label={t.audio.nextSentence}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)]"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlayerExpanded(true)}
              aria-label="Expand player"
              className="min-h-[44px] min-w-[44px] hidden sm:flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)]"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={dismissPlayer}
              aria-label="Close player"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-red-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Full-Screen Audiobook Player Overlay */}
      {playerExpanded && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={t.audio.nowPlaying}
        >
          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between p-5 sm:p-8">
            {/* Top Bar */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPlayerExpanded(false)}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
              <div className="text-center px-3 min-w-0">
                <p className="text-xs font-medium text-[var(--text-muted)]">{t.audio.nowPlaying}</p>
                <p className="truncate text-sm font-semibold">{effectiveProvider.toUpperCase()}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void stopNarration();
                  setPlayerExpanded(false);
                }}
                aria-label={t.audio.stop}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-red-500"
              >
                <Square className="h-4 w-4" />
              </button>
            </div>

            {/* Book Info & Current Spoken Sentence */}
            <div className="my-6 flex flex-col items-center text-center">
              {book?.coverDataUrl ? (
                <img
                  src={book.coverDataUrl}
                  alt={track.bookTitle}
                  className="h-44 w-32 rounded-2xl object-cover border border-[var(--border-subtle)] shadow-md"
                />
              ) : (
                <div className="flex h-44 w-32 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0E6B4E] to-[#083828] text-[#D8B254] shadow-md">
                  <Volume2 className="h-10 w-10" />
                </div>
              )}

              <h2 className="mt-5 font-display text-2xl font-semibold leading-snug">
                {track.bookTitle}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">{track.chapterTitle}</p>

              <div className="mt-5 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left">
                <p className="text-xs font-medium text-[var(--text-muted)] font-mono-num">
                  Segment {currentIndex + 1} / {totalSegments} ({pct}%)
                </p>
                <p className="mt-2 text-base leading-relaxed font-myanmar">
                  {currentSegment?.text || '—'}
                </p>
              </div>

              {audioError && (
                <p className="mt-3 text-xs text-red-500 bg-red-500/10 rounded-xl px-3 py-2">
                  {audioError}
                </p>
              )}
            </div>

            {/* Transport Controls */}
            <div className="space-y-6">
              <div className="flex items-center justify-center gap-5">
                <button
                  type="button"
                  onClick={() => void prevSegment()}
                  className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]"
                  aria-label={t.audio.prevSentence}
                >
                  <SkipBack className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void togglePlayPause()}
                  className="h-16 w-16 flex items-center justify-center rounded-2xl bg-[var(--accent-emerald)] text-white shadow-lg hover:bg-[var(--accent-emerald-hover)]"
                  aria-label={isPlaying ? t.audio.pause : t.audio.play}
                >
                  {isPlaying && !isPaused ? (
                    <Pause className="h-7 w-7" />
                  ) : (
                    <Play className="h-7 w-7 ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void nextSegment()}
                  className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]"
                  aria-label={t.audio.nextSentence}
                >
                  <SkipForward className="h-5 w-5" />
                </button>
              </div>

              {/* Speed & Voice */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div>
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{t.audio.speed}</span>
                    <span className="font-mono-num">{settings.tts.speed.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.8}
                    step={0.1}
                    value={settings.tts.speed}
                    onChange={(e) =>
                      void updateSettings((prev) => ({
                        ...prev,
                        tts: {...prev.tts, speed: Number(e.target.value)},
                      }))
                    }
                    className="mt-2 w-full accent-[var(--accent-emerald)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">{t.audio.selectVoice}</label>
                  {isAndroidNativeApp() ? (
                    <select
                      value={settings.tts.naraVoiceId}
                      onChange={(e) =>
                        void updateSettings((prev) => ({
                          ...prev,
                          tts: {...prev.tts, naraVoiceId: e.target.value},
                        }))
                      }
                      className="w-full min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs"
                    >
                      {NARA_VOICE_CATALOG.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}{' '}
                          {installedNaraVoices.includes(v.id) ? '(Ready)' : '(System Fallback)'}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={settings.tts.webVoiceURI}
                      onChange={(e) =>
                        void updateSettings((prev) => ({
                          ...prev,
                          tts: {...prev.tts, webVoiceURI: e.target.value},
                        }))
                      }
                      className="w-full min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs"
                    >
                      <option value="">Auto ({settings.tts.language})</option>
                      {webVoices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Sleep Timer */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Clock className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>{t.audio.sleepTimer}</span>
                  </div>
                  <span className="font-mono-num text-xs text-[var(--accent-emerald)]">
                    {sleepMode === 'off'
                      ? t.audio.timerOff
                      : sleepMode === 'end-of-chapter'
                        ? t.audio.endOfChapter
                        : formatCountdown(sleepSecondsLeft)}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={cancelSleepTimer}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium ${
                      sleepMode === 'off'
                        ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {t.audio.timerOff}
                  </button>
                  {SLEEP_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSleepMinutes(m)}
                      className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-medium font-mono-num hover:bg-[var(--bg-surface-muted)]"
                    >
                      {m} {t.common.minutesShort}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={setSleepEndOfChapter}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium ${
                      sleepMode === 'end-of-chapter'
                        ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {t.audio.endOfChapter}
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    aria-label={t.audio.customMinutes}
                    className="w-24 min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => setSleepMinutes(Number(customMinutes) || 15)}
                    className="min-h-[40px] rounded-xl bg-[var(--bg-surface-muted)] px-3 text-xs font-medium hover:bg-[var(--border-subtle)]"
                  >
                    {t.audio.customMinutes}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
