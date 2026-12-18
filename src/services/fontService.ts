import type {CustomFontRecord} from '../types/library';

export const BUILTIN_FONTS = [
  {
    id: 'fraunces',
    label: 'Fraunces + Myanmar',
    css: "'Fraunces', 'Noto Sans Myanmar', Georgia, serif",
  },
  {
    id: 'jakarta',
    label: 'Plus Jakarta Sans',
    css: "'Plus Jakarta Sans', 'Noto Sans Myanmar', sans-serif",
  },
  {
    id: 'myanmar-noto',
    label: 'Noto Sans Myanmar',
    css: "'Noto Sans Myanmar', 'Padauk', sans-serif",
  },
  {
    id: 'padauk',
    label: 'Padauk (Myanmar Unicode)',
    css: "'Padauk', 'Noto Sans Myanmar', sans-serif",
  },
  {
    id: 'georgia',
    label: 'Editorial Serif (Georgia)',
    css: "Georgia, 'Noto Sans Myanmar', serif",
  },
] as const;

export function detectFontFormat(fileName: string): CustomFontRecord['format'] | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ttf')) return 'truetype';
  if (lower.endsWith('.otf')) return 'opentype';
  if (lower.endsWith('.woff2')) return 'woff2';
  if (lower.endsWith('.woff')) return 'woff';
  return null;
}

const activeFontUrls = new Map<string, string>();

export function getCustomFontCssRules(fonts: CustomFontRecord[]): string {
  return fonts
    .map((font) => {
      let url = activeFontUrls.get(font.id);
      if (!url) {
        const blob = new Blob([font.data], {type: 'font/ttf'});
        url = URL.createObjectURL(blob);
        activeFontUrls.set(font.id, url);
      }
      const safeName = font.name.replace(/['"\\]/g, '');
      return `@font-face { font-family: '${safeName}'; src: url('${url}') format('${font.format}'); font-display: swap; }`;
    })
    .join('\n');
}

export function registerCustomFontsInDocument(fonts: CustomFontRecord[]): void {
  const styleId = 'thuta-custom-fonts-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = getCustomFontCssRules(fonts);
}
