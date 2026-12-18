import React, {useRef, useState} from 'react';
import {
  CheckCircle2,
  Download,
  Headphones,
  Play,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {useAudio} from '../context/AudioContext';
import {isAndroidNativeApp} from '../services/tts/naraBridge';
import {formatBytes, NARA_VOICE_CATALOG} from '../services/tts/naraCatalog';
import {splitTextIntoSegments} from '../services/tts/ttsService';
import type {TtsProviderMode} from '../types/library';

export const AudioPage: React.FC = () => {
  const {t, books, settings, updateSettings, openBookReader} = useApp();
  const {
    track,
    effectiveProvider,
    webVoices,
    installedNaraVoices,
    naraStorageBytes,
    downloadProgress,
    downloadNaraVoice,
    deleteNaraVoice,
    setPlayerExpanded,
    startNarration,
  } = useAudio();

  const isAndroid = isAndroidNativeApp();
  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingSampleId, setPlayingSampleId] = useState<string | null>(null);

  const toggleSampleAudio = (voiceId: string, url: string) => {
    if (playingSampleId === voiceId && sampleAudioRef.current) {
      sampleAudioRef.current.pause();
      sampleAudioRef.current = null;
      setPlayingSampleId(null);
      return;
    }
    if (sampleAudioRef.current) {
      sampleAudioRef.current.pause();
    }
    const audio = new Audio(url);
    sampleAudioRef.current = audio;
    setPlayingSampleId(voiceId);
    audio.onended = () => setPlayingSampleId(null);
    audio.onerror = () => setPlayingSampleId(null);
    void audio.play().catch(() => setPlayingSampleId(null));
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold">{t.audio.title}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.audio.subtitle}</p>
      </div>

      {/* Environment Boundary & Active Engine Status */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">{t.audio.activeEngine}</p>
            <p className="mt-0.5 text-base font-semibold text-[var(--accent-emerald)]">
              {effectiveProvider === 'nara'
                ? t.audio.providerNara
                : effectiveProvider === 'android-system'
                  ? t.audio.providerAndroidSystem
                  : effectiveProvider === 'web-speech'
                    ? t.audio.providerWebSpeech
                    : 'SpeechSynthesis Unavailable'}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono-num text-[var(--text-muted)]">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-emerald)]" aria-hidden="true" />
            <span>
              {t.audio.storageUsed}: {formatBytes(naraStorageBytes)}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--bg-surface-muted)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">
            {isAndroid ? t.audio.androidReadyTitle : t.audio.webNoticeTitle}
          </p>
          <p className="mt-1">{isAndroid ? t.audio.androidReadyBody : t.audio.webNoticeBody}</p>
        </div>

        {/* Provider & Speech Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              {t.settings.provider}
            </label>
            <select
              value={settings.tts.providerMode}
              onChange={(e) =>
                void updateSettings((prev) => ({
                  ...prev,
                  tts: {...prev.tts, providerMode: e.target.value as TtsProviderMode},
                }))
              }
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs"
            >
              <option value="auto">{t.audio.providerAuto}</option>
              <option value="nara">{t.audio.providerNara}</option>
              <option value="android-system">{t.audio.providerAndroidSystem}</option>
              <option value="web-speech">{t.audio.providerWebSpeech}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              {t.audio.selectVoice}
            </label>
            {isAndroid ? (
              <select
                value={settings.tts.naraVoiceId}
                onChange={(e) =>
                  void updateSettings((prev) => ({
                    ...prev,
                    tts: {...prev.tts, naraVoiceId: e.target.value},
                  }))
                }
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs"
              >
                {NARA_VOICE_CATALOG.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                    {v.kind === 'light' ? ' (Light · 46 KB)' : ''}
                    {installedNaraVoices.includes(v.id) ? ' ✓' : ''}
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
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs"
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

          <div>
            <div className="flex justify-between text-xs font-medium mb-1.5">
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
              className="w-full accent-[var(--accent-emerald)] mt-2"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium mb-1.5">
              <span>{t.audio.pitch}</span>
              <span className="font-mono-num">{settings.tts.pitch.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.1}
              value={settings.tts.pitch}
              onChange={(e) =>
                void updateSettings((prev) => ({
                  ...prev,
                  tts: {...prev.tts, pitch: Number(e.target.value)},
                }))
              }
              className="w-full accent-[var(--accent-emerald)] mt-2"
            />
          </div>
        </div>
      </section>

      {/* Active Narration Banner or Quick Test */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        {track ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--accent-emerald)]">
                {t.audio.nowPlaying}
              </p>
              <h2 className="font-display text-lg font-semibold truncate">{track.bookTitle}</h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">{track.chapterTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setPlayerExpanded(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white"
            >
              <Headphones className="h-4 w-4" />
              <span>Open Full Player</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold">{t.audio.nothingPlaying}</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {t.audio.nothingPlayingDesc}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {books[0] && (
                <button
                  type="button"
                  onClick={() => openBookReader(books[0].id)}
                  className="min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white"
                >
                  {t.common.openReader}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  void startNarration({
                    bookId: 'tts-demo',
                    bookTitle: "THUTA'S LIBRARY Audio Check",
                    chapterTitle: 'Bilingual Voice Test',
                    chapterHref: 'demo',
                    segments: splitTextIntoSegments(
                      settings.language === 'my'
                        ? 'မင်္ဂလာပါ။ သုတစာကြည့်တိုက်မှ ကြိုဆိုပါသည်။'
                        : "Welcome to THUTA'S LIBRARY. Your speech engine is ready.",
                    ),
                    startIndex: 0,
                  })
                }
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
              >
                <Volume2 className="h-4 w-4" />
                <span>Test TTS</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Nara Mini v1 Voice Model Manager */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">{t.audio.voiceCatalog}</h2>
          <a
            href="https://huggingface.co/amkyawdev/nara-mini-v1-voices"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium text-[var(--accent-emerald)] hover:underline"
          >
            amkyawdev/nara-mini-v1-voices (Apache-2.0)
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {NARA_VOICE_CATALOG.map((voice) => {
            const installed = installedNaraVoices.includes(voice.id);
            const prog = downloadProgress[voice.id];
            const isDownloading = prog?.stage === 'downloading' || prog?.stage === 'verifying';
            const pct =
              prog && prog.total > 0 ? Math.min(100, Math.round((prog.done / prog.total) * 100)) : 0;
            const isSamplePlaying = playingSampleId === voice.id;
            const isLight = voice.kind === 'light';
            const needsShoon = isLight && !installedNaraVoices.includes('shoon');
            const isSelected = settings.tts.naraVoiceId === voice.id;

            return (
              <article
                key={voice.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold">
                        {voice.label} · {voice.myanmarLabel}
                      </h3>
                      <p className="mt-1 text-xs text-[var(--text-muted)] font-mono-num">
                        {voice.version} · {formatBytes(voice.totalBytes)} · {voice.sampleRate} Hz ·{' '}
                        {voice.license}
                        {isLight ? ' · Light voice — Shoon engine' : ' · Full pack'}
                      </p>
                      {needsShoon && (
                        <p className="mt-1 text-xs font-medium text-amber-500">
                          Shoon pack ကို အရင် download လုပ်ပါ — ဒီအသံက Shoon engine နဲ့ အလုပ်လုပ်ပါတယ် (46 KB ပဲ)။
                        </p>
                      )}
                    </div>
                    {installed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-emerald)]">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t.audio.installed}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">
                        {t.audio.notInstalled}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-sm text-[var(--text-secondary)]">{voice.description}</p>

                  {/* File & SHA-256 details */}
                  <div className="mt-3 rounded-xl bg-[var(--bg-surface-muted)] p-3 space-y-1 font-mono-num text-[11px] text-[var(--text-muted)]">
                    {voice.files.map((f) => (
                      <div key={f.name} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {f.name} ({formatBytes(f.sizeBytes)})
                        </span>
                        <span className="shrink-0">{f.sha256.slice(0, 12)}…</span>
                      </div>
                    ))}
                  </div>

                  {isDownloading && (
                    <div className="mt-3">
                      <div className="flex justify-between text-xs font-mono-num mb-1">
                        <span>
                          {prog.stage === 'verifying'
                            ? 'Verifying SHA-256...'
                            : `Downloading ${prog.file}`}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                        <div
                          className="h-full bg-[var(--accent-emerald)] transition-all"
                          style={{width: `${pct}%`}}
                        />
                      </div>
                    </div>
                  )}

                  {prog?.stage === 'error' && prog.message && (
                    <p className="mt-2 text-xs text-red-500">{prog.message}</p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSampleAudio(voice.id, voice.sampleAudioUrl)}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs font-medium hover:bg-[var(--bg-surface-muted)]"
                  >
                    {isSamplePlaying ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        <span>{t.audio.stopSample}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>{t.audio.testSample}</span>
                      </>
                    )}
                  </button>

                  {isAndroid ? (
                    installed ? (
                      <>
                      <button
                        type="button"
                        disabled={isSelected}
                        onClick={() =>
                          void updateSettings((prev) => ({
                            ...prev,
                            tts: {...prev.tts, naraVoiceId: voice.id},
                          }))
                        }
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-4 text-xs font-medium text-white disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isSelected ? 'Selected ✓' : 'Use this voice'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteNaraVoice(voice.id)}
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 px-3.5 text-xs font-medium text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.audio.deleteVoice}</span>
                      </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isDownloading || needsShoon}
                        onClick={() => void downloadNaraVoice(voice.id)}
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-emerald-hover)] disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {needsShoon
                            ? 'Download Shoon first'
                            : isLight
                              ? 'Download Light Voice (46 KB)'
                              : t.audio.downloadVoice}
                        </span>
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => void downloadNaraVoice(voice.id)}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface-muted)] px-3.5 text-xs font-medium text-[var(--text-secondary)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Android APK Only ({isLight ? '46 KB' : '181 MB'})</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
