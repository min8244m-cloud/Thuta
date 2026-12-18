import {Capacitor, registerPlugin, type PluginListenerHandle} from '@capacitor/core';
import type {NaraDownloadProgress} from '../../types/library';

export interface NaraAvailableVoice {
  id: string;
  label: string;
  installed: boolean;
  sizeBytes: number;
}

export interface NaraSpeakResult {
  engine: 'nara' | 'android-system';
  sampleRate: number;
  channels: number;
  encoding: string;
  durationMs: number;
  elapsedMs: number;
  phonemes: string;
}

export interface NaraStatusResult {
  nativeSupported: boolean;
  initialized: boolean;
  activeVoiceId: string | null;
  playing: boolean;
  paused: boolean;
  positionMs: number;
  durationMs: number;
  sampleRate: number;
  installedVoices: string[];
  storageUsedBytes: number;
  systemTtsReady: boolean;
}

export interface NaraTtsPlugin {
  initialize(options?: {
    voiceId?: string;
    threads?: number;
    normalizeNumbers?: boolean;
  }): Promise<{initialized: boolean; voiceId: string; sampleRate: number}>;

  getAvailableVoices(): Promise<{voices: NaraAvailableVoice[]}>;

  downloadVoice(options: {voiceId: string}): Promise<{voiceId: string; installed: boolean}>;

  getInstalledVoices(): Promise<{voices: string[]; storageUsedBytes: number}>;

  deleteVoice(options: {voiceId: string}): Promise<{deleted: boolean}>;

  speak(options: {
    text: string;
    voiceId?: string;
    speed?: number;
    useSystemFallback?: boolean;
    language?: string;
    pitch?: number;
  }): Promise<NaraSpeakResult>;

  pause(): Promise<{paused: boolean}>;

  resume(): Promise<{resumed: boolean}>;

  stop(): Promise<{stopped: boolean}>;

  getStatus(): Promise<NaraStatusResult>;

  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: NaraDownloadProgress) => void,
  ): Promise<PluginListenerHandle>;

  addListener(
    eventName: 'playbackComplete',
    listenerFunc: (data: {engine: string}) => void,
  ): Promise<PluginListenerHandle>;

  addListener(
    eventName: 'playbackError',
    listenerFunc: (data: {message: string}) => void,
  ): Promise<PluginListenerHandle>;
}

export const NaraTts = registerPlugin<NaraTtsPlugin>('NaraTts');

export function isAndroidNativeApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
