import type {NaraVoiceModelInfo} from '../../types/library';

const PRIMARY_BASE = 'https://huggingface.co/amkyawdev/nara-mini-v1-voices/resolve/main/onnx';
const FALLBACK_BASE = 'https://huggingface.co/YeeNyunn/nara-mini-v1/resolve/main/onnx';
const SAMPLE_BASE = 'https://huggingface.co/amkyawdev/nara-voice-engine/resolve/main/sample-audio';

function buildFiles(
  voiceId: string,
  encoderSize: number,
  encoderSha: string,
  decoderSize: number,
  decoderSha: string,
  voiceJsonSize: number,
  voiceJsonSha: string,
) {
  return [
    {
      name: 'encoder.onnx' as const,
      sizeBytes: encoderSize,
      sha256: encoderSha,
      url: `${PRIMARY_BASE}/${voiceId}/encoder.onnx`,
      fallbackUrl: `${FALLBACK_BASE}/${voiceId}/encoder.onnx`,
    },
    {
      name: 'decoder.onnx' as const,
      sizeBytes: decoderSize,
      sha256: decoderSha,
      url: `${PRIMARY_BASE}/${voiceId}/decoder.onnx`,
      fallbackUrl: `${FALLBACK_BASE}/${voiceId}/decoder.onnx`,
    },
    {
      name: 'voice.json' as const,
      sizeBytes: voiceJsonSize,
      sha256: voiceJsonSha,
      url: `${PRIMARY_BASE}/${voiceId}/voice.json`,
      fallbackUrl: `${FALLBACK_BASE}/${voiceId}/voice.json`,
    },
  ];
}

function buildLightFiles(voiceId: string, voiceJsonSize: number, voiceJsonSha: string) {
  return [
    {
      name: 'voice.json' as const,
      sizeBytes: voiceJsonSize,
      sha256: voiceJsonSha,
      url: `${PRIMARY_BASE}/${voiceId}/voice.json`,
      fallbackUrl: `${FALLBACK_BASE}/${voiceId}/voice.json`,
    },
  ];
}

export const NARA_VOICE_CATALOG: NaraVoiceModelInfo[] = [
  {
    id: 'shoon',
    label: 'Shoon',
    myanmarLabel: 'ရွှန်း (အမျိုးသမီးအသံ)',
    gender: 'female',
    languages: ['my', 'en'],
    description: 'Warm, clear Burmese & English female narration voice.',
    version: 'nara-mini-v1',
    totalBytes: 78268090 + 111686677 + 40669,
    sampleRate: 24000,
    license: 'Apache-2.0',
    repoUrl: 'https://huggingface.co/amkyawdev/nara-mini-v1-voices',
    sampleAudioUrl: `${SAMPLE_BASE}/shoon.wav`,
    files: buildFiles(
      'shoon',
      78268090,
      '96d01ea2e861cfc38b0423b56f56896404a786382b2af1f4a8299464df6b06ae',
      111686677,
      '317c6248bbee3091152333e0d9976c3005bbf30e131552d4fb2585e879291814',
      40669,
      'e98214f5c1f9710bb4e0ae3e40e6baa3ef3a8667400c0f2bdae8980020717d1a',
    ),
  },
  {
    id: 'thazin',
    label: 'Thazin',
    myanmarLabel: 'သဇင် (အမျိုးသမီးအသံ)',
    gender: 'female',
    languages: ['my', 'en'],
    description: 'Expressive editorial Burmese & English female voice. Light voice (46 KB) — runs on the Shoon engine, download Shoon first.',
    version: 'nara-mini-v1',
    totalBytes: 46149,
    kind: 'light',
    requiresVoiceId: 'shoon',
    sampleRate: 24000,
    license: 'Apache-2.0',
    repoUrl: 'https://huggingface.co/amkyawdev/nara-mini-v1-voices',
    sampleAudioUrl: `${SAMPLE_BASE}/thazin.wav`,
    files: buildLightFiles('thazin', 46149, '56aabb3af53b530e522155ea78edca6547f3eed35da47ff39522d18c4b3a83be'),
  },
  {
    id: 'ko-banyar',
    label: 'Ko Banyar',
    myanmarLabel: 'ကိုဗညား (အမျိုးသားအသံ)',
    gender: 'male',
    languages: ['my', 'en'],
    description: 'Balanced, calm male voice suited for long-form literature.',
    version: 'nara-mini-v1',
    totalBytes: 78268090 + 111686677 + 46161,
    sampleRate: 24000,
    license: 'Apache-2.0',
    repoUrl: 'https://huggingface.co/amkyawdev/nara-mini-v1-voices',
    sampleAudioUrl: `${SAMPLE_BASE}/ko-banyar.wav`,
    files: buildFiles(
      'ko-banyar',
      78268090,
      '272ea5129a268995d17e7c551380fa021300d275f6d1d8c4c4b267bf389f6c77',
      111686677,
      '021077f87009fd406c0b83645c94401f03c4f69cd767a5fb8197d3ba659d250c',
      46161,
      '4d08270607b233aef90d819ef37ed34411c28ac68ae5015343b81e506cb6a694',
    ),
  },
  {
    id: 'htet-myat',
    label: 'Htet Myat',
    myanmarLabel: 'ထက်မြတ် (အမျိုးသားအသံ)',
    gender: 'male',
    languages: ['my', 'en'],
    description: 'Crisp, articulate Burmese & English male narrator voice. Light voice (46 KB) — runs on the Shoon engine, download Shoon first.',
    version: 'nara-mini-v1',
    totalBytes: 46300,
    kind: 'light',
    requiresVoiceId: 'shoon',
    sampleRate: 24000,
    license: 'Apache-2.0',
    repoUrl: 'https://huggingface.co/amkyawdev/nara-mini-v1-voices',
    sampleAudioUrl: `${SAMPLE_BASE}/htet-myat.wav`,
    files: buildLightFiles('htet-myat', 46300, '4f9d724b894d9ad17f055361b465addf4a2b6f20c0b63ae9592a6665015c5c2f'),
  },
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, exp);
  return `${val.toFixed(exp >= 2 ? 1 : 0)} ${units[exp]}`;
}
