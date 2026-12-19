import ePub, {type Book, type NavItem, type Rendition} from 'epubjs';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Bookmark,
  Headphones,
  Highlighter,
  List,
  Maximize2,
  Minimize2,
  Search,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {useAudio} from '../context/AudioContext';
import {getBookFile} from '../db/libraryDb';
import {BUILTIN_FONTS, getCustomFontCssRules} from '../services/fontService';
import {splitTextIntoSegments} from '../services/tts/ttsService';
import type {HighlightColor, SpeechSegment} from '../types/library';
import {PersistentPlayer} from './PersistentPlayer';

interface TocFlatItem {
  id: string;
  label: string;
  href: string;
  depth: number;
}

interface SearchHit {
  cfi: string;
  excerpt: string;
  chapterTitle: string;
}

const HIGHLIGHT_FILLS: Record<HighlightColor, string> = {
  emerald: '#26AD80',
  gold: '#D8B254',
  sky: '#38BDF8',
  rose: '#FB7185',
};

const PAGE_PALETTES = [
  {id: 'paper', label: 'Paper', bg: '#FBFBF8', fg: '#111C16'},
  {id: 'sepia', label: 'Warm Sepia', bg: '#F4ECD8', fg: '#3B2E1E'},
  {id: 'forest', label: 'Forest Dark', bg: '#0E1512', fg: '#E6ECE7'},
  {id: 'amoled', label: 'AMOLED', bg: '#000000', fg: '#F0F4F0'},
];

function flattenToc(items: NavItem[], depth = 0): TocFlatItem[] {
  const out: TocFlatItem[] = [];
  for (const item of items) {
    out.push({
      id: item.id || item.href,
      label: item.label.trim(),
      href: item.href,
      depth,
    });
    if (item.subitems && item.subitems.length > 0) {
      out.push(...flattenToc(item.subitems, depth + 1));
    }
  }
  return out;
}

export const EpubReaderView: React.FC = () => {
  const {
    activeReaderBookId,
    closeBookReader,
    pendingJumpCfi,
    clearPendingJumpCfi,
    books,
    positions,
    bookmarks,
    highlights,
    customFonts,
    settings,
    t,
    updateSettings,
    saveReadingProgress,
    addBookmark,
    removeBookmark,
    addHighlight,
    logReadingTime,
    pushToast,
  } = useApp();

  const {
    track,
    currentSegment,
    isPlaying,
    startNarration,
    registerChapterAdvanceHandler,
  } = useAudio();

  const bookRecord = useMemo(
    () => books.find((b) => b.id === activeReaderBookId) ?? null,
    [activeReaderBookId, books],
  );

  const viewerRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const epubBookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const spokenHighlightCfiRef = useRef<string | null>(null);
  const currentCfiRef = useRef<string>('');
  const currentChapterRef = useRef<{href: string; title: string}>({href: '', title: ''});
  const locationsMovedRef = useRef(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toc, setToc] = useState<TocFlatItem[]>([]);
  const [chapterTitle, setChapterTitle] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [currentCfi, setCurrentCfi] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showChrome, setShowChrome] = useState(true);
  const [pageAnim, setPageAnim] = useState<'next' | 'prev' | null>(null);
  const tapActionRef = useRef<(ratio: number) => void>(() => {});
  const [tapReadMode, setTapReadMode] = useState(false);
  const tapReadModeRef = useRef(false);
  tapReadModeRef.current = tapReadMode;
  const tapReadActionRef = useRef<(blockIndex: number, charOffset: number) => void>(() => {});
  const [showTapBanner, setShowTapBanner] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const autoScrollRef = useRef(true);
  autoScrollRef.current = autoScroll;
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const manualScrollUntilRef = useRef(0);
  const lastRelocatedUiRef = useRef(0);
  const saveProgressTimerRef = useRef<number | null>(null);
  const highlightsSigRef = useRef('');
  const ttsActiveElRef = useRef<HTMLElement | null>(null);

  // Tap-to-read banner: overlay only, auto-hides so it never covers text.
  useEffect(() => {
    if (!tapReadMode) { setShowTapBanner(false); return; }
    setShowTapBanner(true);
    const id = window.setTimeout(() => setShowTapBanner(false), 4000);
    return () => window.clearTimeout(id);
  }, [tapReadMode]);

  const [panel, setPanel] = useState<'none' | 'toc' | 'search' | 'appearance'>('none');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);

  const [selectionState, setSelectionState] = useState<{
    cfiRange: string;
    text: string;
  } | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [showNoteBox, setShowNoteBox] = useState(false);

  const bookHighlights = useMemo(
    () => highlights.filter((h) => h.bookId === activeReaderBookId),
    [activeReaderBookId, highlights],
  );

  const bookBookmarks = useMemo(
    () => bookmarks.filter((b) => b.bookId === activeReaderBookId),
    [activeReaderBookId, bookmarks],
  );

  const currentBookmark = useMemo(
    () => bookBookmarks.find((b) => b.cfi === currentCfi) ?? null,
    [bookBookmarks, currentCfi],
  );

  const getEffectiveColors = useCallback(() => {
    if (!settings.reader.useThemeColors) {
      return {
        bg: settings.reader.backgroundColor,
        fg: settings.reader.foregroundColor,
      };
    }
    if (settings.theme === 'light') return {bg: '#FBFBF8', fg: '#111C16'};
    if (settings.theme === 'amoled') return {bg: '#000000', fg: '#F3F6F3'};
    return {bg: '#0E1512', fg: '#EBF0EC'};
  }, [
    settings.reader.backgroundColor,
    settings.reader.foregroundColor,
    settings.reader.useThemeColors,
    settings.theme,
  ]);

  const applyRenditionStyles = useCallback(
    (rendition: Rendition) => {
      const {bg, fg} = getEffectiveColors();
      const customCss = getCustomFontCssRules(customFonts);

      // Burmese stacked glyphs need generous line-height, and the page
      // margin must never be so small that text touches/clips at the edge.
      const marginH = Math.max(22, settings.reader.marginHorizontal);
      const lineH = Math.max(1.95, settings.reader.lineHeight);
      // Paginated (CSS columns): horizontal padding on body pushes the
      // column past the right edge and clips text. Margins are applied
      // on the viewer container instead, so the iframe is narrower and
      // every column fits fully. Scrolled flow keeps body padding.
      const paginated = settings.reader.flow === 'paginated';
      const padH = paginated ? 0 : marginH;
      rendition.themes.default({
        '*': {
          'box-sizing': 'border-box !important',
          'max-width': '100% !important',
        },
        html: {
          background: `${bg} !important`,
          margin: '0 !important',
          padding: '0 !important',
          'overflow-x': 'hidden !important',
          '-webkit-overflow-scrolling': 'touch',
          'overscroll-behavior-y': 'contain',
        },
        body: {
          background: `${bg} !important`,
          color: `${fg} !important`,
          'font-family': `${settings.reader.fontFamily} !important`,
          'font-size': `${settings.reader.fontSize}px !important`,
          'font-weight': `${settings.reader.fontWeight} !important`,
          'line-height': `${lineH} !important`,
          'text-align': 'left !important',
          'word-spacing': 'normal !important',
          'letter-spacing': 'normal !important',
          margin: '0 !important',
          width: '100% !important',
          'max-width': '100% !important',
          'overflow-x': 'hidden !important',
          'overflow-wrap': 'break-word !important',
          'word-break': 'break-word !important',
          'padding-left': `${padH}px !important`,
          'padding-right': `${padH}px !important`,
          'padding-top': '16px !important',
          'padding-bottom': '16px !important',
        },
        'p, div, span, li, blockquote': {
          color: `${fg} !important`,
          'font-family': `${settings.reader.fontFamily} !important`,
          'line-height': `${lineH} !important`,
          'text-align': 'left !important',
          'word-spacing': 'normal !important',
          'max-width': '100% !important',
          'overflow-wrap': 'break-word !important',
          'word-break': 'break-word !important',
        },
        'img, svg, table, pre': {
          'max-width': '100% !important',
          height: 'auto !important',
        },
        img: {
          'content-visibility': 'auto',
          'contain-intrinsic-size': 'auto 300px',
        },
        'h1, h2, h3, h4': {
          color: `${fg} !important`,
          'font-family': `${settings.reader.fontFamily} !important`,
        },
        a: {
          color: '#26AD80 !important',
        },
      });

      const contentsList = (rendition as unknown as {getContents?: () => Array<{document?: Document}>}).getContents?.() ?? [];
      for (const content of contentsList) {
        const doc = content.document;
        if (!doc) continue;
        let styleEl = doc.getElementById('thuta-reader-custom-fonts') as HTMLStyleElement | null;
        if (!styleEl) {
          styleEl = doc.createElement('style');
          styleEl.id = 'thuta-reader-custom-fonts';
          doc.head?.appendChild(styleEl);
        }
        styleEl.textContent = customCss;
      }
    },
    [customFonts, getEffectiveColors, settings.reader],
  );

  // Sync style updates when appearance settings change
  useEffect(() => {
    if (renditionRef.current) {
      applyRenditionStyles(renditionRef.current);
    }
  }, [applyRenditionStyles]);

  // Render persisted highlights inside rendition
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    const sig = bookHighlights.map((h) => h.id + h.cfiRange).join('|');
    if (sig === highlightsSigRef.current) return;
    highlightsSigRef.current = sig;
    for (const hl of bookHighlights) {
      try {
        rendition.annotations.remove(hl.cfiRange, 'highlight');
      } catch {
        // ignore if not added
      }
      try {
        rendition.annotations.highlight(
          hl.cfiRange,
          {id: hl.id},
          () => {},
          `hl-${hl.color}`,
          {
            fill: HIGHLIGHT_FILLS[hl.color],
            'fill-opacity': '0.32',
            'mix-blend-mode': 'multiply',
          },
        );
      } catch {
        // ignore invalid range for current section
      }
    }
  }, [bookHighlights]);

  // Spoken highlight + auto-scroll. DOM class on the paragraph (cheap,
  // no annotation redraw, no rendition.display jump while scrolling).
  useEffect(() => {
    const clearActive = () => {
      ttsActiveElRef.current?.classList.remove('thuta-tts-active');
      ttsActiveElRef.current = null;
    };
    if (
      !settings.tts.highlightSpokenSentence ||
      track?.bookId !== activeReaderBookId ||
      !currentSegment
    ) { clearActive(); return; }

    const rendition = renditionRef.current as unknown as {
      getContents?: () => Array<{document?: Document}>;
      display?: (t: string) => Promise<unknown>;
    } | null;
    const docs = (rendition?.getContents?.() ?? []).map((c) => c.document).filter(Boolean) as Document[];
    let activeEl: HTMLElement | null = null;
    for (const doc of docs) {
      if (!doc.getElementById('thuta-tts-style')) {
        const st = doc.createElement('style');
        st.id = 'thuta-tts-style';
        st.textContent = '.thuta-tts-active{background:rgba(216,178,84,.48)!important;border-radius:8px;box-shadow:0 0 0 4px rgba(216,178,84,.48);transition:background .35s ease}';
        doc.head?.appendChild(st);
      }
      const blocks = Array.from(doc.body?.querySelectorAll('p, h1, h2, h3, h4, li, blockquote') ?? [])
        .filter((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().length > 0);
      const idx = currentSegment.blockIndex;
      if (typeof idx === 'number' && blocks[idx]) {
        const txt = (blocks[idx].textContent || '').replace(/\s+/g, ' ').trim();
        if (txt.includes(currentSegment.text.slice(0, 24))) { activeEl = blocks[idx] as HTMLElement; break; }
      }
      const found = blocks.find((b) => (b.textContent || '').replace(/\s+/g, ' ').includes(currentSegment.text.slice(0, 40)));
      if (found) { activeEl = found as HTMLElement; break; }
    }
    if (ttsActiveElRef.current !== activeEl) {
      clearActive();
      if (activeEl) { activeEl.classList.add('thuta-tts-active'); ttsActiveElRef.current = activeEl; }
    }
    if (!isPlaying || !autoScrollRef.current) return;
    if (Date.now() < manualScrollUntilRef.current) { setAutoScrollPaused(true); return; }
    setAutoScrollPaused(false);
    if (activeEl) {
      const rect = activeEl.getBoundingClientRect();
      const vh = activeEl.ownerDocument?.documentElement?.clientHeight || window.innerHeight;
      const visible = rect.bottom > 60 && rect.top < vh - 60;
      if (!visible) {
        if (settings.reader.flow === 'scrolled') {
          activeEl.scrollIntoView({behavior: 'smooth', block: 'center'});
        } else if (currentSegment.cfiRange) {
          void rendition?.display?.(currentSegment.cfiRange)?.catch?.(() => {});
        }
      }
    } else if (settings.reader.flow === 'paginated' && currentSegment.cfiRange) {
      void rendition?.display?.(currentSegment.cfiRange)?.catch?.(() => {});
    }
  }, [activeReaderBookId, currentSegment, isPlaying, settings.tts.highlightSpokenSentence, settings.reader.flow, track?.bookId, autoScroll]);

  // Initialize EPUB.js reader
  useEffect(() => {
    if (!activeReaderBookId || !viewerRef.current) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    locationsMovedRef.current = 0;

    (async () => {
      try {
        const buffer = await getBookFile(activeReaderBookId);
        if (!buffer) throw new Error('Book binary is missing from IndexedDB.');
        if (cancelled || !viewerRef.current) return;

        const book = ePub(buffer);
        epubBookRef.current = book;
        await book.ready;
        if (cancelled || !viewerRef.current) return;

        const nav = await book.loaded.navigation;
        const flatToc = flattenToc(nav?.toc || []);
        setToc(flatToc);

        const rendition = book.renderTo(viewerRef.current, {
          width: '100%',
          height: '100%',
          flow: settings.reader.flow,
          spread: 'none',
          manager: settings.reader.flow === 'scrolled' ? 'continuous' : 'default',
        });
        renditionRef.current = rendition;

        rendition.hooks.content.register((contents: {document: Document}) => {
          const doc = contents.document;
          if (!doc) return;
          const styleEl = doc.createElement('style');
          styleEl.id = 'thuta-reader-custom-fonts';
          styleEl.textContent = getCustomFontCssRules(customFonts);
          doc.head?.appendChild(styleEl);
          // Tap zones: left = prev page, right = next page, centre =
          // toggle header/player. Ignore taps that select text or hit links.
          // Tap-to-read: with headphones mode ON a tap on the text (not the
          // page-turn edges) starts narration from that sentence; a
          // long-press does the same at any time.
          const blockSelector = 'p, h1, h2, h3, h4, li, blockquote';
          const locateTap = (x: number, y: number): {blockIndex: number; charOffset: number} | null => {
            try {
              const d = doc as Document & {
                caretRangeFromPoint?: (x: number, y: number) => Range | null;
                caretPositionFromPoint?: (x: number, y: number) => {offsetNode: Node; offset: number} | null;
              };
              let node: Node | null = null;
              let offset = 0;
              const range = d.caretRangeFromPoint?.(x, y);
              if (range) { node = range.startContainer; offset = range.startOffset; }
              else {
                const pos = d.caretPositionFromPoint?.(x, y);
                if (pos) { node = pos.offsetNode; offset = pos.offset; }
              }
              const el = (node?.nodeType === 1 ? (node as HTMLElement) : node?.parentElement) ?? null;
              const block = el?.closest?.(blockSelector) as HTMLElement | null;
              if (!block) return null;
              const blocks = Array.from(doc.body.querySelectorAll(blockSelector))
                .filter((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().length > 0);
              const blockIndex = blocks.indexOf(block);
              if (blockIndex < 0) return null;
              let charOffset = 0;
              if (node) {
                const pre = doc.createRange();
                pre.selectNodeContents(block);
                pre.setEnd(node, offset);
                charOffset = pre.toString().replace(/\s+/g, ' ').length;
              }
              return {blockIndex, charOffset};
            } catch { return null; }
          };
          let suppressClickUntil = 0;
          doc.addEventListener('click', (ev: MouseEvent) => {
            if (Date.now() < suppressClickUntil) return;
            const sel = doc.getSelection?.()?.toString()?.trim();
            if (sel) return;
            const target = ev.target as HTMLElement | null;
            if (target?.closest?.('a')) return;
            const w = doc.documentElement?.clientWidth || window.innerWidth || 1;
            const ratio = ev.clientX / w;
            if (tapReadModeRef.current && (settings.reader.flow !== 'paginated' || (ratio >= 0.15 && ratio <= 0.85))) {
              const loc = locateTap(ev.clientX, ev.clientY);
              if (loc) { tapReadActionRef.current(loc.blockIndex, loc.charOffset); return; }
            }
            tapActionRef.current(ratio);
          });
          let touchX: number | null = null;
          let touchY: number | null = null;
          let longPressTimer: number | null = null;
          const clearLongPress = () => {
            if (longPressTimer !== null) { window.clearTimeout(longPressTimer); longPressTimer = null; }
          };
          doc.addEventListener('touchstart', (ev: TouchEvent) => {
            touchX = ev.touches[0]?.clientX ?? null;
            touchY = ev.touches[0]?.clientY ?? null;
            clearLongPress();
            if (touchX !== null && touchY !== null) {
              const lx = touchX; const ly = touchY;
              longPressTimer = window.setTimeout(() => {
                longPressTimer = null;
                const loc = locateTap(lx, ly);
                if (loc) {
                  suppressClickUntil = Date.now() + 700;
                  tapReadActionRef.current(loc.blockIndex, loc.charOffset);
                }
              }, 550);
            }
          }, {passive: true});
          doc.addEventListener('wheel', () => { manualScrollUntilRef.current = Date.now() + 6000; }, {passive: true});
          doc.addEventListener('touchmove', (ev: TouchEvent) => {
            manualScrollUntilRef.current = Date.now() + 6000;
            if (touchX === null || touchY === null) return;
            const dx = (ev.touches[0]?.clientX ?? touchX) - touchX;
            const dy = (ev.touches[0]?.clientY ?? touchY) - touchY;
            if (Math.abs(dx) > 12 || Math.abs(dy) > 12) clearLongPress();
          }, {passive: true});
          doc.addEventListener('touchend', (ev: TouchEvent) => {
            clearLongPress();
            if (touchX === null) return;
            const dx = (ev.changedTouches[0]?.clientX ?? touchX) - touchX;
            touchX = null; touchY = null;
            if (Math.abs(dx) > 60 && Date.now() >= suppressClickUntil) tapActionRef.current(dx < 0 ? 0.9 : 0.1);
          }, {passive: true});
        });

        applyRenditionStyles(rendition);

        const startTarget = pendingJumpCfi || positions[activeReaderBookId]?.cfi || undefined;
        try {
          await rendition.display(startTarget);
        } catch {
          await rendition.display();
        }
        if (pendingJumpCfi) clearPendingJumpCfi();

        rendition.on('relocated', (location: {start?: {cfi?: string; href?: string; percentage?: number; displayed?: {page?: number; total?: number}}}) => {
          const cfi = location?.start?.cfi || '';
          const href = location?.start?.href || '';
          const pct = Math.round(((location?.start?.percentage ?? 0) * 100) * 10) / 10;
          const matchedToc = flatToc.find((item) => href && item.href.includes(href.split('#')[0]));
          const resolvedTitle = matchedToc?.label || bookRecord?.title || 'Chapter';
          currentCfiRef.current = cfi;
          currentChapterRef.current = {href, title: resolvedTitle};
          locationsMovedRef.current += 1;
          // Scrolled flow fires this constantly: throttle React state and
          // debounce the DB write so scrolling stays smooth.
          const now = Date.now();
          if (now - lastRelocatedUiRef.current > 350) {
            lastRelocatedUiRef.current = now;
            setCurrentCfi(cfi);
            setChapterTitle(resolvedTitle);
            setProgressPct(pct);
          }
          if (cfi) {
            if (saveProgressTimerRef.current) window.clearTimeout(saveProgressTimerRef.current);
            saveProgressTimerRef.current = window.setTimeout(() => {
              setCurrentCfi(cfi); setChapterTitle(resolvedTitle); setProgressPct(pct);
              void saveReadingProgress({
                bookId: activeReaderBookId, cfi, percentage: pct,
                chapterHref: href, chapterTitle: resolvedTitle,
                currentPage: location?.start?.displayed?.page ?? 1,
                totalPages: location?.start?.displayed?.total ?? 1,
                updatedAt: Date.now(),
              });
            }, 1200);
          }
        });

        rendition.on('selected', (cfiRange: string, contents: {window: Window}) => {
          const selText = contents?.window?.getSelection?.()?.toString()?.trim() || '';
          if (selText) {
            setSelectionState({cfiRange, text: selText});
            setShowNoteBox(false);
            setNoteInput('');
          }
        });

        // Generate locations asynchronously for accurate percentage tracking
        book.locations.generate(1024).catch(() => {});

        if (!cancelled) setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to render EPUB.');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (locationsMovedRef.current > 0 && activeReaderBookId) {
        void logReadingTime(activeReaderBookId, 0, locationsMovedRef.current);
      }
      try {
        renditionRef.current?.destroy();
      } catch {
        // ignore
      }
      try {
        epubBookRef.current?.destroy();
      } catch {
        // ignore
      }
      renditionRef.current = null;
      epubBookRef.current = null;
    };
    // Re-init reader only when active book or flow layout changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeReaderBookId, settings.reader.flow]);

  // Periodic reading time tracker (every 15 seconds while open)
  useEffect(() => {
    if (!activeReaderBookId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void logReadingTime(activeReaderBookId, 15, 0);
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [activeReaderBookId, logReadingTime]);

  const goPage = useCallback((dir: 1 | -1) => {
    setPageAnim(dir > 0 ? 'next' : 'prev');
    if (dir > 0) void renditionRef.current?.next();
    else void renditionRef.current?.prev();
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') goPage(1);
      if (e.key === 'ArrowLeft') goPage(-1);
      if (e.key === 'Escape' && panel !== 'none') setPanel('none');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panel, goPage]);

  const extractVisibleChapterSegments = useCallback((): SpeechSegment[] => {
    const rendition = renditionRef.current as unknown as {
      getContents?: () => Array<{document?: Document; cfiFromRange?: (r: Range) => string}>;
    } | null;
    const contents = rendition?.getContents?.()?.[0];
    const doc = contents?.document;
    if (!doc?.body) return [];

    const nodes = Array.from(doc.body.querySelectorAll('p, h1, h2, h3, h4, li, blockquote'));
    const segments: SpeechSegment[] = [];
    let index = 0;
    let blockIndex = -1;

    for (const el of nodes) {
      const rawText = el.textContent?.replace(/\s+/g, ' ').trim() || '';
      if (!rawText) continue;
      blockIndex += 1;

      let cfiRange: string | undefined;
      if (contents?.cfiFromRange) {
        try {
          const range = doc.createRange();
          range.selectNodeContents(el);
          cfiRange = contents.cfiFromRange(range);
        } catch {
          cfiRange = undefined;
        }
      }

      const subChunks = splitTextIntoSegments(rawText);
      let cursor = 0;
      for (const sub of subChunks) {
        const found = rawText.indexOf(sub.text, cursor);
        const charStart = found >= 0 ? found : cursor;
        const charEnd = charStart + sub.text.length;
        cursor = charEnd;
        segments.push({
          index: index++,
          text: sub.text,
          cfiRange,
          blockIndex,
          charStart,
          charEnd,
        });
      }
    }

    if (segments.length === 0) {
      const fallbackText = doc.body.textContent || '';
      return splitTextIntoSegments(fallbackText);
    }
    return segments;
  }, []);

  const handleListenCurrentChapter = useCallback(async () => {
    if (!bookRecord) return;
    const segments = extractVisibleChapterSegments();
    if (segments.length === 0) {
      pushToast('error', 'No readable text found on this chapter.');
      return;
    }
    await startNarration({
      bookId: bookRecord.id,
      bookTitle: bookRecord.title,
      chapterTitle: chapterTitle || bookRecord.title,
      chapterHref: currentChapterRef.current.href || 'chapter',
      segments,
    });
  }, [bookRecord, chapterTitle, extractVisibleChapterSegments, pushToast, startNarration]);

  const handleListenChapter = useCallback(async (item: TocFlatItem) => {
    if (!bookRecord) return;
    setPanel('none');
    setTapReadMode(true);
    try { await renditionRef.current?.display(item.href); } catch { /* ignore */ }
    await new Promise((r) => setTimeout(r, 450));
    const segments = extractVisibleChapterSegments();
    if (segments.length === 0) { pushToast('error', 'No readable text found on this chapter.'); return; }
    await startNarration({
      bookId: bookRecord.id, bookTitle: bookRecord.title,
      chapterTitle: item.label, chapterHref: item.href, segments, startIndex: 0,
    });
  }, [bookRecord, extractVisibleChapterSegments, pushToast, startNarration]);

  // Tap-to-read: start narration from the tapped sentence, then continue
  // sequentially. Highlight + page-follow reuse the spoken-segment effect.
  const handleTapRead = useCallback(async (blockIndex: number, charOffset: number) => {
    if (!bookRecord) return;
    const segments = extractVisibleChapterSegments();
    if (segments.length === 0) {
      pushToast('error', 'No readable text found on this chapter.');
      return;
    }
    let startIndex = segments.findIndex(
      (seg) => seg.blockIndex === blockIndex && charOffset < (seg.charEnd ?? Infinity),
    );
    if (startIndex < 0) {
      startIndex = segments.findIndex((seg) => (seg.blockIndex ?? -1) > blockIndex);
    }
    if (startIndex < 0) startIndex = segments.length - 1;
    setTapReadMode(true);
    setShowChrome(true);
    await startNarration({
      bookId: bookRecord.id,
      bookTitle: bookRecord.title,
      chapterTitle: chapterTitle || bookRecord.title,
      chapterHref: currentChapterRef.current.href || 'chapter',
      segments,
      startIndex,
    });
  }, [bookRecord, chapterTitle, extractVisibleChapterSegments, pushToast, startNarration]);
  tapReadActionRef.current = (b, c) => { void handleTapRead(b, c); };

  const toggleTapReadMode = useCallback(() => {
    setTapReadMode((prev) => {
      const next = !prev;
      pushToast('info', next
        ? '🎧 ဖတ်စေချင်တဲ့ စာကြောင်းကို ထောက်နှိပ်ပါ — အဲဒီနေရာက စဖတ်ပါမယ်'
        : 'Tap-to-read ပိတ်လိုက်ပါပြီ');
      return next;
    });
  }, [pushToast]);

  // Register chapter auto-advance for audiobook playback
  useEffect(() => {
    registerChapterAdvanceHandler(async () => {
      const rendition = renditionRef.current;
      const book = epubBookRef.current;
      if (!rendition || !book || !bookRecord) return false;

      const spine = book.spine as unknown as {
        spineItems?: Array<{href: string; index: number}>;
        get?: (target: string) => {index: number} | null;
      };
      const items = spine?.spineItems || [];
      const curIdx = items.findIndex((i) =>
        currentChapterRef.current.href.includes(i.href),
      );
      if (curIdx >= 0 && curIdx + 1 < items.length) {
        const nextItem = items[curIdx + 1];
        await rendition.display(nextItem.href);
        await new Promise((r) => setTimeout(r, 350));
        const segments = extractVisibleChapterSegments();
        if (segments.length > 0) {
          await startNarration({
            bookId: bookRecord.id,
            bookTitle: bookRecord.title,
            chapterTitle: currentChapterRef.current.title || nextItem.href,
            chapterHref: nextItem.href,
            segments,
            startIndex: 0,
          });
          return true;
        }
      }
      return false;
    });
    return () => registerChapterAdvanceHandler(null);
  }, [bookRecord, extractVisibleChapterSegments, registerChapterAdvanceHandler, startNarration]);

  const handleToggleBookmark = async () => {
    if (!bookRecord || !currentCfi) return;
    if (currentBookmark) {
      await removeBookmark(currentBookmark.id);
      pushToast('info', 'Bookmark removed.');
      return;
    }
    const segments = extractVisibleChapterSegments();
    const excerpt = segments[0]?.text?.slice(0, 140) || chapterTitle || bookRecord.title;
    await addBookmark({
      bookId: bookRecord.id,
      cfi: currentCfi,
      chapterTitle: chapterTitle || bookRecord.title,
      excerpt,
      note: '',
    });
    pushToast('success', 'Bookmark saved.');
  };

  const handleCreateHighlight = async (color: HighlightColor) => {
    if (!selectionState || !bookRecord) return;
    await addHighlight({
      bookId: bookRecord.id,
      cfiRange: selectionState.cfiRange,
      text: selectionState.text,
      note: noteInput.trim(),
      color,
      chapterTitle: chapterTitle || bookRecord.title,
    });
    setSelectionState(null);
    setShowNoteBox(false);
    setNoteInput('');
    pushToast('success', 'Highlight saved.');
  };

  const handleSpeakSelection = async () => {
    if (!selectionState || !bookRecord) return;
    const segments = splitTextIntoSegments(selectionState.text).map((s) => ({
      ...s,
      cfiRange: selectionState.cfiRange,
    }));
    await startNarration({
      bookId: bookRecord.id,
      bookTitle: bookRecord.title,
      chapterTitle: `${chapterTitle || 'Selection'}`,
      chapterHref: `${currentChapterRef.current.href}-sel`,
      segments,
      startIndex: 0,
    });
    setSelectionState(null);
  };

  const handleSearchInBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const book = epubBookRef.current;
    const q = searchQuery.trim();
    if (!book || !q) return;

    setSearching(true);
    setSearchHits([]);
    try {
      const spine = book.spine as unknown as {
        spineItems?: Array<{
          href: string;
          load: (loader: unknown) => Promise<unknown>;
          find: (query: string) => Array<{cfi: string; excerpt: string}>;
          unload: () => void;
        }>;
      };
      const items = spine?.spineItems || [];
      const hits: SearchHit[] = [];

      for (const item of items) {
        try {
          await item.load(book.load.bind(book));
          const found = item.find(q);
          const matchedToc = toc.find((tItem) => tItem.href.includes(item.href));
          for (const f of found.slice(0, 8)) {
            hits.push({
              cfi: f.cfi,
              excerpt: f.excerpt,
              chapterTitle: matchedToc?.label || item.href,
            });
          }
        } catch {
          // ignore chapter load failure
        } finally {
          try {
            item.unload();
          } catch {
            // ignore
          }
        }
        if (hits.length >= 40) break;
      }
      setSearchHits(hits);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setIsFullscreen(false); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  tapActionRef.current = (ratio: number) => {
    if (settings.reader.flow !== 'paginated') {
      setShowChrome((v) => !v);
      return;
    }
    if (ratio < 0.3) goPage(-1);
    else if (ratio > 0.7) goPage(1);
    else setShowChrome((v) => !v);
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const el = viewerRef.current;
        if (el && renditionRef.current) renditionRef.current.resize(el.clientWidth, el.clientHeight);
      } catch { /* ignore */ }
    }, 60);
    return () => window.clearTimeout(id);
  }, [showChrome, isFullscreen]);

  if (!activeReaderBookId || !bookRecord) return null;
  const {bg} = getEffectiveColors();

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 flex flex-col relative bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      {/* Reader Header */}
      {!isFullscreen && showChrome && (<header className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 sm:px-4 pt-safe">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={closeBookReader}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium hover:bg-[var(--bg-surface-muted)] shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{t.reader.backToLibrary}</span>
          </button>
          <div className="min-w-0 pl-1">
            <p className="truncate text-sm font-semibold">{bookRecord.title}</p>
            <p className="truncate text-[11px] text-[var(--text-muted)] font-mono-num">
              {chapterTitle || bookRecord.author} · {progressPct}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleTapReadMode}
            onDoubleClick={() => void handleListenCurrentChapter()}
            aria-label="ထောက်တဲ့နေရာက စဖတ်ရန်"
            aria-pressed={tapReadMode}
            title="ထောက်တဲ့နေရာက စဖတ်ရန်"
            className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${tapReadMode ? 'bg-[var(--accent-emerald)] text-white' : 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'}`}
          >
            <Headphones className="h-4 w-4" />
            <span className="hidden md:inline">{t.reader.listenChapter}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleBookmark()}
            aria-label={t.reader.addBookmark}
            title={t.reader.addBookmark}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)] ${
              currentBookmark ? 'text-[var(--accent-gold)]' : ''
            }`}
          >
            <Bookmark className={`h-4 w-4 ${currentBookmark ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'toc' ? 'none' : 'toc'))}
            aria-label={t.reader.toc}
            title={t.reader.toc}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)] ${
              panel === 'toc' ? 'bg-[var(--bg-surface-muted)] text-[var(--accent-emerald)]' : ''
            }`}
          >
            <List className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'search' ? 'none' : 'search'))}
            aria-label={t.reader.searchBook}
            title={t.reader.searchBook}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)] ${
              panel === 'search' ? 'bg-[var(--bg-surface-muted)] text-[var(--accent-emerald)]' : ''
            }`}
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'appearance' ? 'none' : 'appearance'))}
            aria-label={t.reader.appearance}
            title={t.reader.appearance}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)] ${
              panel === 'appearance'
                ? 'bg-[var(--bg-surface-muted)] text-[var(--accent-emerald)]'
                : ''
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? t.reader.exitFullscreen : t.reader.fullscreen}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]"
          >
            {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
        </div>
      </header>)}
      {tapReadMode && showTapBanner && !isFullscreen && (
        <div className="pointer-events-auto absolute inset-x-3 top-16 z-[55] flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent-emerald)]/95 px-3 py-2 text-center text-xs font-semibold text-white shadow-lg">
          <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>ဖတ်စေချင်တဲ့ စာကြောင်းကို ထောက်နှိပ်ပါ — အဲဒီနေရာက စဖတ်ပါမယ် (ဘေးအစွန်းနှိပ်ရင် စာမျက်နှာလှန်မယ်)</span>
          <button type="button" onClick={() => setTapReadMode(false)} aria-label="ပိတ်ရန်" className="shrink-0 rounded-full p-0.5 hover:bg-white/20"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {isFullscreen && (<button type="button" onClick={() => void toggleFullscreen()} aria-label={t.reader.exitFullscreen} className="fixed right-3 top-3 z-[60] flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"><Minimize2 className="h-5 w-5" /></button>)}

      {/* Main Reader Viewport */}
      <div className="relative flex-1 overflow-hidden" style={{backgroundColor: bg}}>
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg-canvas)]/90">
            <p className="text-sm font-medium text-[var(--text-secondary)]">{t.common.loading}</p>
          </div>
        )}

        {loadError && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-canvas)]">
            <p className="text-sm font-semibold text-red-500">{loadError}</p>
            <button
              type="button"
              onClick={closeBookReader}
              className="mt-4 min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white"
            >
              {t.reader.backToLibrary}
            </button>
          </div>
        )}

        <div
          className={`mx-auto h-full w-full max-w-4xl ${pageAnim === 'next' ? 'thuta-page-next' : pageAnim === 'prev' ? 'thuta-page-prev' : ''}`}
          onAnimationEnd={() => setPageAnim(null)}
          style={settings.reader.flow === 'paginated'
            ? {paddingLeft: Math.max(22, settings.reader.marginHorizontal), paddingRight: Math.max(22, settings.reader.marginHorizontal), boxSizing: 'border-box'}
            : undefined}
        >
          <div ref={viewerRef} className="h-full w-full" />
        </div>

        {/* Text Selection Floating Action Bar */}
        {selectionState && (
          <div className="fixed bottom-20 left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                {t.reader.selectionTitle}
              </span>
              <button
                type="button"
                onClick={() => setSelectionState(null)}
                aria-label={t.common.close}
                className="p-1 rounded-lg hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)] line-clamp-2 italic">
              &ldquo;{selectionState.text}&rdquo;
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(['emerald', 'gold', 'sky', 'rose'] as HighlightColor[]).map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => void handleCreateHighlight(color)}
                  aria-label={`Highlight ${color}`}
                  className="h-9 w-9 rounded-xl border border-black/10 flex items-center justify-center"
                  style={{backgroundColor: HIGHLIGHT_FILLS[color]}}
                >
                  <Highlighter className="h-4 w-4 text-white" />
                </button>
              ))}

              <button
                type="button"
                onClick={() => setShowNoteBox((v) => !v)}
                className="min-h-[36px] rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-muted)]"
              >
                {t.reader.addNote}
              </button>

              <button
                type="button"
                onClick={() => void handleSpeakSelection()}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-3 text-xs font-medium text-white"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{t.reader.speakSelection}</span>
              </button>
            </div>

            {showNoteBox && (
              <div className="mt-3 space-y-2">
                <textarea
                  rows={2}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={t.reader.notePlaceholder}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent-emerald)]"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateHighlight('gold')}
                  className="w-full min-h-[38px] rounded-xl bg-[var(--accent-emerald)] text-xs font-medium text-white"
                >
                  {t.common.save}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Side Drawers (TOC / Search / Appearance) */}
        {panel !== 'none' && (
          <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <h2 className="font-display text-base font-semibold">
                {panel === 'toc'
                  ? t.reader.toc
                  : panel === 'search'
                    ? t.reader.searchBook
                    : t.reader.appearance}
              </h2>
              <button
                type="button"
                onClick={() => setPanel('none')}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {panel === 'toc' && (
                <div className="space-y-1">
                  {toc.length === 0 ? (
                    <p className="text-sm text-[var(--text-muted)]">{t.common.none}</p>
                  ) : (
                    toc.map((item, idx) => (
                      <div key={`${item.id}-${idx}`} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            void renditionRef.current?.display(item.href);
                            setPanel('none');
                          }}
                          style={{paddingLeft: `${12 + item.depth * 14}px`}}
                          className="flex-1 min-h-[44px] rounded-xl py-2 pr-3 text-left text-sm hover:bg-[var(--bg-surface-muted)] transition-colors"
                        >
                          {item.label}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleListenChapter(item)}
                          aria-label={`${item.label} နားထောင်ရန်`}
                          title="ဒီအခန်းက စဖတ်ရန်"
                          className="flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--accent-emerald-soft)] px-2.5 text-xs font-semibold text-[var(--accent-emerald)]"
                        >
                          <Volume2 className="h-4 w-4" />
                          <span>ဖတ်ရန်</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {panel === 'search' && (
                <div>
                  <form onSubmit={(e) => void handleSearchInBook(e)} className="flex gap-2">
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t.reader.searchBookPlaceholder}
                      className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-emerald)]"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white"
                    >
                      {t.common.search}
                    </button>
                  </form>

                  <div className="mt-4 space-y-2">
                    {searching && (
                      <p className="text-xs text-[var(--text-muted)]">{t.reader.searching}</p>
                    )}
                    {!searching && searchHits.length === 0 && searchQuery.trim() !== '' && (
                      <p className="text-xs text-[var(--text-muted)]">{t.reader.noSearchResults}</p>
                    )}
                    {searchHits.map((hit, idx) => (
                      <button
                        key={`${hit.cfi}-${idx}`}
                        type="button"
                        onClick={() => {
                          void renditionRef.current?.display(hit.cfi);
                          setPanel('none');
                        }}
                        className="w-full rounded-xl border border-[var(--border-subtle)] p-3 text-left hover:bg-[var(--bg-surface-muted)]"
                      >
                        <p className="text-[11px] font-medium text-[var(--accent-emerald)]">
                          {hit.chapterTitle}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-3">
                          {hit.excerpt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {panel === 'appearance' && (
                <div className="space-y-5">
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
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span>{t.reader.fontSize}</span>
                      <span className="font-mono-num">{settings.reader.fontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={32}
                      step={1}
                      value={settings.reader.fontSize}
                      onChange={(e) =>
                        void updateSettings((prev) => ({
                          ...prev,
                          reader: {...prev.reader, fontSize: Number(e.target.value)},
                        }))
                      }
                      className="w-full accent-[var(--accent-emerald)]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span>{t.reader.fontWeight}</span>
                      <span className="font-mono-num">{settings.reader.fontWeight}</span>
                    </div>
                    <input
                      type="range"
                      min={300}
                      max={700}
                      step={100}
                      value={settings.reader.fontWeight}
                      onChange={(e) =>
                        void updateSettings((prev) => ({
                          ...prev,
                          reader: {...prev.reader, fontWeight: Number(e.target.value)},
                        }))
                      }
                      className="w-full accent-[var(--accent-emerald)]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span>{t.reader.lineHeight}</span>
                      <span className="font-mono-num">{settings.reader.lineHeight.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={1.6}
                      max={2.4}
                      step={0.05}
                      value={settings.reader.lineHeight}
                      onChange={(e) =>
                        void updateSettings((prev) => ({
                          ...prev,
                          reader: {...prev.reader, lineHeight: Number(e.target.value)},
                        }))
                      }
                      className="w-full accent-[var(--accent-emerald)]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span>{t.reader.margins}</span>
                      <span className="font-mono-num">{settings.reader.marginHorizontal}px</span>
                    </div>
                    <input
                      type="range"
                      min={22}
                      max={80}
                      step={2}
                      value={settings.reader.marginHorizontal}
                      onChange={(e) =>
                        void updateSettings((prev) => ({
                          ...prev,
                          reader: {...prev.reader, marginHorizontal: Number(e.target.value)},
                        }))
                      }
                      className="w-full accent-[var(--accent-emerald)]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                        {t.reader.alignment}
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
                        {(['left', 'justify'] as const).map((align) => (
                          <button
                            key={align}
                            type="button"
                            onClick={() =>
                              void updateSettings((prev) => ({
                                ...prev,
                                reader: {...prev.reader, textAlign: align},
                              }))
                            }
                            className={`min-h-[36px] rounded-lg text-xs font-medium ${
                              settings.reader.textAlign === align
                                ? 'bg-[var(--bg-surface)] shadow-sm'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {align === 'left' ? t.reader.alignLeft : t.reader.alignJustify}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                        {t.reader.flowMode}
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
                        {(['paginated', 'scrolled'] as const).map((flow) => (
                          <button
                            key={flow}
                            type="button"
                            onClick={() =>
                              void updateSettings((prev) => ({
                                ...prev,
                                reader: {...prev.reader, flow},
                              }))
                            }
                            className={`min-h-[36px] rounded-lg text-xs font-medium ${
                              settings.reader.flow === flow
                                ? 'bg-[var(--bg-surface)] shadow-sm'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {flow === 'paginated' ? t.reader.paginated : t.reader.scrolled}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[var(--text-muted)] mb-2">
                      {t.reader.pageColors}
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {PAGE_PALETTES.map((pal) => (
                        <button
                          key={pal.id}
                          type="button"
                          onClick={() =>
                            void updateSettings((prev) => ({
                              ...prev,
                              reader: {
                                ...prev.reader,
                                useThemeColors: false,
                                backgroundColor: pal.bg,
                                foregroundColor: pal.fg,
                              },
                            }))
                          }
                          className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-medium flex items-center gap-2"
                          style={{backgroundColor: pal.bg, color: pal.fg}}
                        >
                          <span className="h-3 w-3 rounded-full border border-current" />
                          <span>{pal.label}</span>
                        </button>
                      ))}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs">
                        <span>{t.reader.foreground}</span>
                        <input
                          type="color"
                          value={settings.reader.foregroundColor}
                          onChange={(e) =>
                            void updateSettings((prev) => ({
                              ...prev,
                              reader: {
                                ...prev.reader,
                                useThemeColors: false,
                                foregroundColor: e.target.value,
                              },
                            }))
                          }
                        />
                      </label>
                      <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs">
                        <span>{t.reader.background}</span>
                        <input
                          type="color"
                          value={settings.reader.backgroundColor}
                          onChange={(e) =>
                            void updateSettings((prev) => ({
                              ...prev,
                              reader: {
                                ...prev.reader,
                                useThemeColors: false,
                                backgroundColor: e.target.value,
                              },
                            }))
                          }
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {isPlaying && track?.bookId === activeReaderBookId && !isFullscreen && (
        <button
          type="button"
          onClick={() => { manualScrollUntilRef.current = 0; setAutoScrollPaused(false); setAutoScroll((v) => !v); }}
          className="absolute bottom-24 right-3 z-[55] rounded-full bg-black/60 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm"
        >
          {autoScrollPaused ? '▶ Auto-scroll ပြန်ဖွင့်ရန်' : autoScroll ? 'Auto-scroll: ဖွင့်ထား' : 'Auto-scroll: ပိတ်ထား'}
        </button>
      )}
      {!isFullscreen && showChrome && <PersistentPlayer insideReader /> }
    </div>
  );
};
