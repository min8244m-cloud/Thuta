import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Flame,
  Headphones,
  Heart,
  Map as MapIcon,
  Search,
} from 'lucide-react';
import {useAudio} from '../context/AudioContext';
import {splitTextIntoSegments} from '../services/tts/ttsService';

interface RoadmapBook {
  id: string;
  stage: number;
  title: string;
  author: string;
  bg: string;
  text: string;
  accent: string;
  summary: string;
  keys: string[];
  actions: string[];
  quote: string;
  deep: {sections: Array<{heading: string; paragraphs: string[]}>} | null;
}
interface RoadmapDomain {
  id: number;
  name: string;
  myanmar: string;
  books: RoadmapBook[];
}

const READ_KEY = 'thuta_roadmap_read_v1';
const FAV_KEY = 'thuta_roadmap_favs_v1';
const ACTIVITY_KEY = 'thuta_roadmap_activity_v1';

function loadSet(key: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || '[]') as string[]);
  } catch {
    return new Set();
  }
}
function saveSet(key: string, value: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...value]));
  } catch {
    /* storage unavailable */
  }
}
function loadActivity(): string[] {
  try {
    return JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]') as string[];
  } catch {
    return [];
  }
}
function todayKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  return d.toISOString().slice(0, 10);
}
function calcStreak(activity: string[]): number {
  const days = new Set(activity);
  let streak = 0;
  let offset = days.has(todayKey(0)) ? 0 : 1;
  while (days.has(todayKey(offset))) {
    streak += 1;
    offset += 1;
  }
  return streak;
}

type View =
  | {kind: 'domains'}
  | {kind: 'domain'; domainId: number}
  | {kind: 'book'; domainId: number; bookId: string}
  | {kind: 'progress'};

export const RoadmapPage: React.FC = () => {
  const {startNarration} = useAudio();
  const [domains, setDomains] = useState<RoadmapDomain[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({kind: 'domains'});
  const [query, setQuery] = useState('');
  const [readBooks, setReadBooks] = useState<Set<string>>(() => loadSet(READ_KEY));
  const [favBooks, setFavBooks] = useState<Set<string>>(() => loadSet(FAV_KEY));
  const [activity, setActivity] = useState<string[]>(() => loadActivity());

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}roadmap-data.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<{domains: RoadmapDomain[]}>;
      })
      .then((data) => {
        if (!cancelled) setDomains(data.domains);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'load failed');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allBooks = useMemo(() => domains?.flatMap((d) => d.books) ?? [], [domains]);
  const streak = useMemo(() => calcStreak(activity), [activity]);
  const completedDomains = useMemo(
    () =>
      domains?.filter((d) => d.books.every((b) => readBooks.has(b.id))).length ?? 0,
    [domains, readBooks],
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !domains) return null;
    return domains.flatMap((d) =>
      d.books
        .filter(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.author.toLowerCase().includes(q) ||
            d.name.toLowerCase().includes(q) ||
            d.myanmar.includes(query.trim()),
        )
        .map((b) => ({domain: d, book: b})),
    );
  }, [query, domains]);

  const toggleRead = (bookId: string) => {
    setReadBooks((prev) => {
      const next = new Set(prev);
      if (next.has(bookId)) {
        next.delete(bookId);
      } else {
        next.add(bookId);
        setActivity((act) => {
          const days = [...new Set([...act, todayKey(0)])];
          try {
            localStorage.setItem(ACTIVITY_KEY, JSON.stringify(days));
          } catch {
            /* ignore */
          }
          return days;
        });
      }
      saveSet(READ_KEY, next);
      return next;
    });
  };
  const toggleFav = (bookId: string) => {
    setFavBooks((prev) => {
      const next = new Set(prev);
      if (next.has(bookId)) next.delete(bookId);
      else next.add(bookId);
      saveSet(FAV_KEY, next);
      return next;
    });
  };

  // Parts in narration order; each part knows its first segment index so a
  // tap on any paragraph can start reading from there (tap-to-read).
  const narrationParts = (book: RoadmapBook): string[] => [
    `${book.title}. ${book.author}.`,
    book.summary,
    ...book.keys,
    ...book.actions,
    book.quote,
    ...(book.deep?.sections.flatMap((sec) => [sec.heading, ...sec.paragraphs]) ?? []),
  ];
  const listen = (domain: RoadmapDomain, book: RoadmapBook, fromPart = 0) => {
    const parts = narrationParts(book);
    const segments = parts.flatMap((part) => splitTextIntoSegments(part));
    let startIndex = 0;
    for (let i = 0; i < Math.min(fromPart, parts.length); i++) {
      startIndex += splitTextIntoSegments(parts[i]).length;
    }
    void startNarration({
      bookId: `roadmap-${book.id}`,
      bookTitle: book.title,
      chapterTitle: domain.myanmar,
      chapterHref: `roadmap-${book.id}`,
      segments,
      startIndex: Math.min(startIndex, Math.max(0, segments.length - 1)),
    });
  };
  // Part indexes: 0 title, 1 summary, then keys, actions, quote, deep.
  const partIndex = (book: RoadmapBook, kind: 'summary' | 'key' | 'action' | 'quote' | 'deep', i = 0, j = 0) => {
    if (kind === 'summary') return 1;
    if (kind === 'key') return 2 + i;
    if (kind === 'action') return 2 + book.keys.length + i;
    if (kind === 'quote') return 2 + book.keys.length + book.actions.length;
    let idx = 3 + book.keys.length + book.actions.length;
    const sections = book.deep?.sections ?? [];
    for (let sIdx = 0; sIdx < i && sIdx < sections.length; sIdx++) {
      idx += 1 + sections[sIdx].paragraphs.length;
    }
    return idx + 1 + j;
  };
  const tapProps = (domain: RoadmapDomain, book: RoadmapBook, part: number) => ({
    onClick: () => listen(domain, book, part),
    title: 'ထောက်တဲ့နေရာက စဖတ်ရန်',
    className: 'cursor-pointer rounded-lg px-1 -mx-1 active:bg-[var(--accent-emerald-soft)]',
  });

  if (error) {
    return (
      <div className="py-16 text-center space-y-2">
        <p className="text-base font-semibold">လမ်းညွှန် data ဖွင့်မရပါ</p>
        <p className="text-xs text-[var(--text-muted)]">{error}</p>
      </div>
    );
  }
  if (!domains) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-[var(--text-muted)]">22 Life Domains Roadmap ဖွင့်နေပါတယ်…</p>
      </div>
    );
  }

  const header = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold">
            <MapIcon className="h-6 w-6 text-[var(--accent-emerald)]" aria-hidden="true" />
            22 Life Domains Roadmap
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            လမ်းညွှန် — နယ်ပယ် ၂၂ ခု၊ စာအုပ် ၁၁၀ အုပ် အနှစ်ချုပ်
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 rounded-full bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-500">
          <Flame className="h-4 w-4" aria-hidden="true" />
          {streak > 0 ? `${streak} ရက်` : 'စတင်ပါ'}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setView({kind: 'domains'})}
          className={`min-h-[42px] flex-1 rounded-xl px-3 text-sm font-semibold ${
            view.kind !== 'progress'
              ? 'bg-[var(--accent-emerald)] text-white'
              : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          🗺️ လမ်းညွှန်
        </button>
        <button
          type="button"
          onClick={() => setView({kind: 'progress'})}
          className={`min-h-[42px] flex-1 rounded-xl px-3 text-sm font-semibold ${
            view.kind === 'progress'
              ? 'bg-[var(--accent-emerald)] text-white'
              : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <BarChart3 className="mr-1 inline h-4 w-4" aria-hidden="true" />
          တိုးတက်မှု
        </button>
      </div>
      {view.kind === 'domains' && (
        <label className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="စာအုပ် / စာရေးသူ / နယ်ပယ် ရှာဖွေရန်"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
      )}
    </div>
  );

  const bookRow = (domain: RoadmapDomain, book: RoadmapBook) => (
    <button
      key={book.id}
      type="button"
      onClick={() => setView({kind: 'book', domainId: domain.id, bookId: book.id})}
      className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left"
    >
      <span
        className="flex h-20 w-14 shrink-0 flex-col justify-between rounded-lg p-1.5"
        style={{background: book.bg, color: book.text}}
      >
        <span className="text-[9px] font-bold leading-tight line-clamp-4">{book.title}</span>
        <span className="text-[8px] opacity-80 line-clamp-1">{book.author}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{book.title}</span>
        <span className="block truncate text-xs text-[var(--text-muted)]">
          {book.author} · အဆင့် {book.stage}
        </span>
        <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-[var(--text-secondary)]">
          {book.summary}
        </span>
      </span>
      {readBooks.has(book.id) ? (
        <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent-emerald)]" aria-hidden="true" />
      ) : (
        <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
      )}
    </button>
  );

  let body: React.ReactNode = null;

  if (view.kind === 'progress') {
    const pct = allBooks.length ? Math.round((readBooks.size / allBooks.length) * 100) : 0;
    body = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {[
            {label: 'ဆက်တိုက်ရက် 🔥', value: `${streak} ရက်`},
            {label: 'ဖတ်ပြီးစာအုပ်', value: `${readBooks.size} / ${allBooks.length}`},
            {label: 'ပြီးဆုံးနယ်ပယ်', value: `${completedDomains} / 22`},
            {label: 'အကြိုက်ဆုံး ❤️', value: `${favBooks.size}`},
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center"
            >
              <p className="text-2xl font-bold">{s.value}</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{s.label}</p>
            </div>
          ))}
        </div>
        <div>
          <div className="mb-1.5 flex justify-between text-xs text-[var(--text-muted)]">
            <span>စုစုပေါင်း တိုးတက်မှု</span>
            <span>{pct}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
            <div
              className="h-full rounded-full bg-[var(--accent-emerald)]"
              style={{width: `${pct}%`}}
            />
          </div>
        </div>
        <div className="space-y-2">
          {domains.map((d) => {
            const done = d.books.filter((b) => readBooks.has(b.id)).length;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setView({kind: 'domain', domainId: d.id})}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left"
              >
                <span className="flex justify-between text-sm">
                  <span className="font-medium">
                    {d.id}. {d.myanmar}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    {done}/{d.books.length}
                  </span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                  <span
                    className="block h-full bg-[var(--accent-emerald)]"
                    style={{width: `${(done / d.books.length) * 100}%`}}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  } else if (view.kind === 'book') {
    const domain = domains.find((d) => d.id === view.domainId);
    const book = domain?.books.find((b) => b.id === view.bookId);
    if (domain && book) {
      const isRead = readBooks.has(book.id);
      const isFav = favBooks.has(book.id);
      body = (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setView({kind: 'domain', domainId: domain.id})}
            className="flex min-h-[40px] items-center gap-1 text-sm font-medium text-[var(--accent-emerald)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {domain.myanmar}
          </button>
          <div className="flex gap-4">
            <div
              className="flex h-40 w-28 shrink-0 flex-col justify-between rounded-xl p-2.5"
              style={{background: book.bg, color: book.text}}
            >
              <span className="text-xs font-bold leading-snug">{book.title}</span>
              <span className="text-[10px] opacity-85">{book.author}</span>
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-snug">{book.title}</h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {book.author} · {domain.name} · အဆင့် {book.stage}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => listen(domain, book)}
                  className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-3.5 text-sm font-semibold text-white"
                >
                  <Headphones className="h-4 w-4" aria-hidden="true" /> နားထောင်ရန်
                </button>
                <button
                  type="button"
                  onClick={() => toggleFav(book.id)}
                  aria-label="အကြိုက်ဆုံး"
                  className={`flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border ${
                    isFav
                      ? 'border-red-400 text-red-500'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  <Heart className="h-5 w-5" fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)]">🎧 ဖတ်စေချင်တဲ့ စာပိုဒ်ကို ထောက်နှိပ်ရင် အဲဒီနေရာက စဖတ်ပါမယ်</p>
          <section className="space-y-2">
            <h3 className="font-bold">အနှစ်ချုပ်</h3>
            <p {...tapProps(domain, book, partIndex(book, 'summary'))} className="cursor-pointer rounded-lg px-1 -mx-1 text-[15px] leading-[1.95] active:bg-[var(--accent-emerald-soft)]">{book.summary}</p>
          </section>
          <section className="space-y-2">
            <h3 className="font-bold">အဓိက အချက်များ</h3>
            {book.keys.map((k, i) => (
              <p key={k} onClick={() => listen(domain, book, partIndex(book, 'key', i))} title="ထောက်တဲ့နေရာက စဖတ်ရန်" className="cursor-pointer rounded-lg px-1 -mx-1 text-[15px] leading-[1.95] active:bg-[var(--accent-emerald-soft)]">
                • {k}
              </p>
            ))}
          </section>
          <section className="space-y-2">
            <h3 className="font-bold">လက်တွေ့ လုပ်ဆောင်ရန်</h3>
            {book.actions.map((a, i) => (
              <p key={a} onClick={() => listen(domain, book, partIndex(book, 'action', i))} title="ထောက်တဲ့နေရာက စဖတ်ရန်" className="cursor-pointer rounded-lg px-1 -mx-1 text-[15px] leading-[1.95] active:bg-[var(--accent-emerald-soft)]">
                ✓ {a}
              </p>
            ))}
          </section>
          <blockquote onClick={() => listen(domain, book, partIndex(book, 'quote'))} title="ထောက်တဲ့နေရာက စဖတ်ရန်" className="cursor-pointer rounded-2xl border-l-4 border-[var(--accent-emerald)] bg-[var(--bg-surface)] p-4 text-[15px] italic leading-[1.95] active:bg-[var(--accent-emerald-soft)]">
            “{book.quote}”
          </blockquote>

          {book.deep && (
            <section className="space-y-4">
              <h3 className="flex items-center gap-2 font-bold">
                <BookOpen className="h-5 w-5 text-[var(--accent-emerald)]" aria-hidden="true" />
                အသေးစိတ် အနှစ်ချုပ်
              </h3>
              {book.deep.sections.map((sec, sIdx) => (
                <div key={sec.heading} className="space-y-2">
                  <h4 className="font-semibold text-[var(--accent-emerald)]">{sec.heading}</h4>
                  {sec.paragraphs.map((p, i) => (
                    <p key={i} onClick={() => listen(domain, book, partIndex(book, 'deep', sIdx, i))} title="ထောက်တဲ့နေရာက စဖတ်ရန်" className="cursor-pointer rounded-lg px-1 -mx-1 text-[15px] leading-[1.95] active:bg-[var(--accent-emerald-soft)]">
                      {p}
                    </p>
                  ))}
                </div>
              ))}
            </section>
          )}

          <button
            type="button"
            onClick={() => toggleRead(book.id)}
            className={`min-h-[48px] w-full rounded-xl text-sm font-bold ${
              isRead
                ? 'border border-[var(--accent-emerald)] text-[var(--accent-emerald)]'
                : 'bg-[var(--accent-emerald)] text-white'
            }`}
          >
            {isRead ? '✓ ဖတ်ပြီးပြီ (ပြန်ဖျက်ရန် နှိပ်ပါ)' : 'ဖတ်ပြီးပြီ မှတ်ရန်'}
          </button>
        </div>
      );
    }
  } else if (view.kind === 'domain') {
    const domain = domains.find((d) => d.id === view.domainId);
    if (domain) {
      const done = domain.books.filter((b) => readBooks.has(b.id)).length;
      body = (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setView({kind: 'domains'})}
            className="flex min-h-[40px] items-center gap-1 text-sm font-medium text-[var(--accent-emerald)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> လမ်းညွှန်
          </button>
          <div>
            <h2 className="text-lg font-bold">
              {domain.id}. {domain.myanmar}
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              {domain.name} · စာအုပ် {domain.books.length} အုပ် · ဖတ်ပြီး {done}
            </p>
          </div>
          {domain.books.map((b) => bookRow(domain, b))}
        </div>
      );
    }
  } else if (searchResults) {
    body = (
      <div className="space-y-3">
        <p className="text-sm text-[var(--text-muted)]">ရှာတွေ့တာ {searchResults.length} အုပ်</p>
        {searchResults.map(({domain, book}) => bookRow(domain, book))}
      </div>
    );
  } else {
    body = (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {domains.map((d) => {
          const done = d.books.filter((b) => readBooks.has(b.id)).length;
          const first = d.books[0];
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setView({kind: 'domain', domainId: d.id})}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left"
            >
              <span
                className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold"
                style={{background: first?.bg, color: first?.text}}
              >
                {d.id}
              </span>
              <span className="block font-bold leading-snug">{d.myanmar}</span>
              <span className="mt-0.5 block text-xs text-[var(--text-muted)]">{d.name}</span>
              <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <span
                  className="block h-full bg-[var(--accent-emerald)]"
                  style={{width: `${(done / d.books.length) * 100}%`}}
                />
              </span>
              <span className="mt-1.5 block text-xs text-[var(--text-muted)]">
                စာအုပ် {d.books.length} အုပ် · ဖတ်ပြီး {done}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {header}
      {body}
    </div>
  );
};
