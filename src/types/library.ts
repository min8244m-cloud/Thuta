export type ThemeMode = 'light' | 'dark' | 'amoled';
export type UILanguage = 'en' | 'my';
export type NavTab = 'home' | 'library' | 'roadmap' | 'audio' | 'bookmarks' | 'settings';

export type ReaderAlignment = 'left' | 'justify';
export type ReaderFlow = 'paginated' | 'scrolled';

export interface ReaderSettings {
  fontFamily: string;
  fontSize: number; // px, 14..32
  fontWeight: number; // 400..700
  lineHeight: number; // 1.2..2.2
  marginHorizontal: number; // px, 12..80
  textAlign: ReaderAlignment;
  flow: ReaderFlow;
  foregroundColor: string;
  backgroundColor: string;
  useThemeColors: boolean;
}

export type TtsProviderMode = 'auto' | 'nara' | 'android-system' | 'web-speech';

export interface TtsSettings {
  providerMode: TtsProviderMode;
  naraVoiceId: string;
  webVoiceURI: string;
  language: string;
  speed: number; // 0.6..1.8
  pitch: number; // 0.7..1.4
  autoAdvanceChapter: boolean;
  highlightSpokenSentence: boolean;
}

export interface AppSettings {
  id: 'app-settings';
  theme: ThemeMode;
  language: UILanguage;
  reader: ReaderSettings;
  tts: TtsSettings;
  dailyGoalMinutes: number;
}

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  language: string;
  publisher: string;
  description: string;
  category: string;
  collections: string[];
  favorite: boolean;
  fileSize: number;
  fileName: string;
  coverDataUrl: string | null;
  spineCount: number;
  addedAt: number;
  lastOpenedAt: number | null;
  completed: boolean;
  completedAt: number | null;
}

export interface BookFileRecord {
  bookId: string;
  data: ArrayBuffer;
}

export interface ReadingPosition {
  bookId: string;
  cfi: string;
  percentage: number; // 0..100
  chapterHref: string;
  chapterTitle: string;
  currentPage: number;
  totalPages: number;
  updatedAt: number;
}

export interface BookmarkItem {
  id: string;
  bookId: string;
  cfi: string;
  chapterTitle: string;
  excerpt: string;
  note: string;
  createdAt: number;
}

export type HighlightColor = 'emerald' | 'gold' | 'sky' | 'rose';

export interface HighlightItem {
  id: string;
  bookId: string;
  cfiRange: string;
  text: string;
  note: string;
  color: HighlightColor;
  chapterTitle: string;
  createdAt: number;
}

export interface ReadingCollection {
  id: string;
  name: string;
  createdAt: number;
}

export interface DailyReadingSession {
  date: string; // YYYY-MM-DD
  secondsRead: number;
  locationsRead: number;
  bookIds: string[];
}

export interface CustomFontRecord {
  id: string;
  name: string;
  format: 'truetype' | 'opentype' | 'woff2' | 'woff';
  data: ArrayBuffer;
  addedAt: number;
}

export interface NaraVoiceFileMeta {
  name: 'encoder.onnx' | 'decoder.onnx' | 'voice.json';
  sizeBytes: number;
  sha256: string;
  url: string;
  fallbackUrl: string;
}

export interface NaraVoiceModelInfo {
  id: 'shoon' | 'thazin' | 'ko-banyar' | 'htet-myat';
  label: string;
  myanmarLabel: string;
  gender: 'female' | 'male';
  languages: string[];
  description: string;
  version: string;
  totalBytes: number;
  sampleRate: number;
  license: string;
  repoUrl: string;
  sampleAudioUrl: string;
  files: NaraVoiceFileMeta[];
  /** 'full' = own 181 MB pack; 'light' = voice.json only, runs on the Shoon engine. */
  kind?: 'full' | 'light';
  requiresVoiceId?: string;
}

export interface NaraDownloadProgress {
  voiceId: string;
  file: string;
  done: number;
  total: number;
  stage: 'downloading' | 'verifying' | 'ready' | 'error';
  message?: string;
}

export interface SpeechSegment {
  index: number;
  text: string;
  cfiRange?: string;
  // Tap-to-read mapping: which block element + char range inside it.
  blockIndex?: number;
  charStart?: number;
  charEnd?: number;
}

export type SleepTimerMode = 'off' | 'minutes' | 'end-of-chapter';

export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: number;
  appName: "THUTA'S LIBRARY";
  settings: AppSettings;
  books: BookRecord[];
  positions: ReadingPosition[];
  bookmarks: BookmarkItem[];
  highlights: HighlightItem[];
  collections: ReadingCollection[];
  readingSessions: DailyReadingSession[];
}
