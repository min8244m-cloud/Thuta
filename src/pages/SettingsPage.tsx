import React, {useRef, useState} from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  Globe,
  Moon,
  Sun,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {BUILTIN_FONTS} from '../services/fontService';
import {formatBytes} from '../services/tts/naraCatalog';
import type {ThemeMode, UILanguage} from '../types/library';

export const SettingsPage: React.FC = () => {
  const {
    t,
    settings,
    setTheme,
    setLanguage,
    updateSettings,
    customFonts,
    importCustomFont,
    removeCustomFont,
    storageInfo,
    exportBackup,
    restoreBackup,
    resetAllLocalData,
    pushToast,
  } = useApp();

  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold">{t.settings.title}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.settings.subtitle}</p>
      </div>

      {/* Appearance & Bilingual Language */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <h2 className="font-display text-lg font-semibold">{t.settings.appearance}</h2>

        <div>
          <p className="text-xs font-medium text-[var(--text-muted)] mb-2">{t.settings.theme}</p>
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                {id: 'light', label: t.settings.themeLight, Icon: Sun},
                {id: 'dark', label: t.settings.themeDark, Icon: Moon},
                {id: 'amoled', label: t.settings.themeAmoled, Icon: Moon},
              ] as Array<{id: ThemeMode; label: string; Icon: typeof Sun}>
            ).map(({id, label, Icon}) => (
              <button
                key={id}
                type="button"
                onClick={() => void setTheme(id)}
                className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl border px-3 text-xs sm:text-sm font-medium transition-colors ${
                  settings.theme === id
                    ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
            {t.settings.uiLanguage}
          </p>
          <div className="grid grid-cols-2 gap-2.5 max-w-md">
            {(
              [
                {id: 'en', label: 'English'},
                {id: 'my', label: 'မြန်မာ (Unicode)'},
              ] as Array<{id: UILanguage; label: string}>
            ).map(({id, label}) => (
              <button
                key={id}
                type="button"
                onClick={() => void setLanguage(id)}
                className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors ${
                  settings.language === id
                    ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Default Reader Typography & Custom Fonts */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <h2 className="font-display text-lg font-semibold">{t.settings.readerDefaults}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              {t.reader.fontFamily}
            </label>
            <select
              value={settings.reader.fontFamily}
              onChange={(e) =>
                void updateSettings((prev) => ({
                  ...prev,
                  reader: {...prev.reader, fontFamily: e.target.value},
                }))
              }
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              {BUILTIN_FONTS.map((f) => (
                <option key={f.id} value={f.css}>
                  {f.label}
                </option>
              ))}
              {customFonts.map((cf) => (
                <option key={cf.id} value={`'${cf.name}', 'Noto Sans Myanmar', sans-serif`}>
                  {cf.name} (Custom)
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium mb-1.5">
              <span>{t.reader.fontSize}</span>
              <span className="font-mono-num">{settings.reader.fontSize}px</span>
            </div>
            <input
              type="range"
              min={14}
              max={32}
              value={settings.reader.fontSize}
              onChange={(e) =>
                void updateSettings((prev) => ({
                  ...prev,
                  reader: {...prev.reader, fontSize: Number(e.target.value)},
                }))
              }
              className="w-full accent-[var(--accent-emerald)] mt-2"
            />
          </div>
        </div>

        {/* Custom Fonts Manager */}
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">{t.settings.customFonts}</h3>
              <p className="text-xs text-[var(--text-muted)]">{t.settings.fontHint}</p>
            </div>
            <input
              ref={fontInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importCustomFont(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fontInputRef.current?.click()}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs font-medium hover:bg-[var(--bg-surface-muted)]"
            >
              <Type className="h-4 w-4" aria-hidden="true" />
              <span>{t.settings.importFont}</span>
            </button>
          </div>

          {customFonts.length > 0 && (
            <div className="space-y-2">
              {customFonts.map((cf) => (
                <div
                  key={cf.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium">{cf.name}</p>
                    <p className="text-[11px] font-mono-num text-[var(--text-muted)]">
                      {cf.format} · {formatBytes(cf.data.byteLength)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeCustomFont(cf.id)}
                    aria-label={`Remove ${cf.name}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Storage Diagnostics & JSON Backup / Restore */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-[var(--accent-emerald)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">{t.settings.storageSection}</h2>
        </div>

        <div className="rounded-xl bg-[var(--bg-surface-muted)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--text-muted)]">{t.settings.usedQuota}</p>
            <p className="font-mono-num text-base font-semibold">
              {formatBytes(storageInfo.usageBytes)}
              {storageInfo.quotaBytes > 0 && ` / ${formatBytes(storageInfo.quotaBytes)}`}
            </p>
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            {storageInfo.persisted ? 'Persistent Storage Granted' : 'Standard Browser Quota'}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {t.settings.backupHint}
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void exportBackup()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-emerald-hover)]"
          >
            <Download className="h-4 w-4" />
            <span>{t.settings.exportBackup}</span>
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void restoreBackup(file).catch((err) =>
                  pushToast('error', err instanceof Error ? err.message : 'Restore failed'),
                );
              }
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
          >
            <Upload className="h-4 w-4" />
            <span>{t.settings.importBackup}</span>
          </button>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] p-4 text-xs text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">
            {t.settings.hostingNoticeTitle}
          </p>
          <p className="mt-1 leading-relaxed">{t.settings.hostingNoticeBody}</p>
        </div>
      </section>

      {/* Open Source Licenses & Attribution */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="font-display text-lg font-semibold">{t.settings.aboutSection}</h2>
        <div className="text-xs leading-relaxed text-[var(--text-secondary)] space-y-2">
          <p>
            <strong>THUTA&apos;S LIBRARY</strong> · Offline EPUB Reader &amp; Audiobook Studio.
          </p>
          <p>
            <strong>Nara Mini v1 (Apache-2.0):</strong> Copyright 2026 Nara contributors
            (naraaudio.app). Adapted from Kokoro-82M (hexgrad, Apache-2.0) and synthetic voice
            training with VoxCPM2 (OpenBMB, Apache-2.0).
          </p>
          <p>
            <strong>CMU Pronouncing Dictionary (BSD-2):</strong> Copyright (C) 1993-2015 Carnegie
            Mellon University.
          </p>
          <p>
            <strong>EPUB Rendering &amp; Storage:</strong> EPUB.js, JSZip, idb, ONNX Runtime Android,
            and Capacitor.
          </p>
        </div>
      </section>

      {/* Reset Confirmation */}
      <section className="rounded-2xl border border-red-500/30 bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex items-center gap-2 text-red-500">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">{t.settings.dangerZone}</h2>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[44px] rounded-xl border border-red-500/40 px-4 text-sm font-medium text-red-500 hover:bg-red-500/10"
          >
            {t.settings.resetApp}
          </button>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-red-500">{t.settings.resetConfirm}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void resetAllLocalData();
                  setConfirmReset(false);
                }}
                className="min-h-[42px] rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
              >
                {t.common.confirm}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-medium"
              >
                {t.common.cancel}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
