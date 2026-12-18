import React, {useMemo, useRef, useState} from 'react';
import {
  Download,
  ExternalLink,
  FolderPlus,
  Heart,
  Info,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {BookCover} from '../components/BookCover';
import {BookDetailsModal} from '../components/BookDetailsModal';
import {useApp} from '../context/AppContext';
import {formatBytes} from '../services/tts/naraCatalog';
import type {BookRecord} from '../types/library';

type SortKey = 'recent' | 'added' | 'title' | 'progress';

export const LibraryPage: React.FC = () => {
  const {
    t,
    books,
    positions,
    collections,
    importEpubFiles,
    importStarterBook,
    openBookReader,
    toggleFavorite,
    createCollection,
    removeCollection,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [filterScope, setFilterScope] = useState<string>('all'); // 'all' | 'favorites' | 'completed' | 'col:<id>' | 'cat:<name>'
  const [newColName, setNewColName] = useState('');
  const [showNewCol, setShowNewCol] = useState(false);
  const [selectedBook, setSelectedBook] = useState<BookRecord | null>(null);
  const [libraryTab, setLibraryTab] = useState<'books' | 'authors'>('books');
  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(null);
  const authors = useMemo(() => {
    const map = new Map<string, BookRecord[]>();
    for (const b of books) { const a = (b.author || 'Unknown').trim() || 'Unknown'; map.set(a, [...(map.get(a) ?? []), b]); }
    return Array.from(map.entries()).map(([name, list]) => ({name, list})).sort((x, y) => x.name.localeCompare(y.name));
  }, [books]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const b of books) {
      if (b.category) set.add(b.category);
    }
    return Array.from(set).sort();
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = books.filter((b) => {
      if (selectedAuthor && (b.author || 'Unknown').trim() !== selectedAuthor) return false;
      if (filterScope === 'favorites' && !b.favorite) return false;
      if (filterScope === 'completed' && !b.completed) return false;
      if (filterScope.startsWith('col:')) {
        const colId = filterScope.slice(4);
        if (!b.collections.includes(colId)) return false;
      }
      if (filterScope.startsWith('cat:')) {
        const cat = filterScope.slice(4);
        if (b.category !== cat) return false;
      }
      if (q) {
        const hay = `${b.title} ${b.author} ${b.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'added') return b.addedAt - a.addedAt;
      if (sortBy === 'progress') {
        return (positions[b.id]?.percentage ?? 0) - (positions[a.id]?.percentage ?? 0);
      }
      return (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt);
    });
  }, [books, filterScope, positions, search, sortBy, selectedAuthor]);

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    await createCollection(newColName);
    setNewColName('');
    setShowNewCol(false);
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub,application/epub+zip"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void importEpubFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold">{t.library.title}</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.library.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewCol((v) => !v)}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t.library.newCollection}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-emerald-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t.common.importBook}</span>
          </button>
        </div>
      </div>

      {/* Get Books + Import Guidance */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              window.open('https://saroatsin.com/books?sort=views', '_blank', 'noopener')
            }
            className="inline-flex items-center gap-2 min-h-[48px] rounded-xl bg-[var(--accent-gold)] px-5 text-sm font-semibold text-black hover:opacity-90"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>စာအုပ်များရယူရန်</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 min-h-[48px] rounded-xl bg-[var(--accent-emerald)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-emerald-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>+ EPUB ထည့်သွင်းရန်</span>
          </button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          "စာအုပ်များရယူရန်" ကို နှိပ်ရင် စာအုပ်စင် website ပွင့်လာပါမယ် — sign-in ဝင်ပြီး
          ကြိုက်တဲ့ စာအုပ်ကို ကိုယ်တိုင် download လုပ်ပါ။ ပြီးရင် "+ EPUB ထည့်သွင်းရန်" ကို
          နှိပ်ပြီး Downloads ထဲက EPUB file ကို ရွေးထည့်လိုက်ရင် ဒီ app ထဲမှာ offline
          ဖတ်လို့/နားထောင်လို့ ရပါမယ်။
        </p>
      </div>

      {/* Create Collection Form */}
      {showNewCol && (
        <form
          onSubmit={(e) => void handleCreateCollection(e)}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <input
            type="text"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder={t.library.collectionNamePlaceholder}
            className="flex-1 min-w-[200px] min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
          />
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white"
          >
            {t.common.save}
          </button>
        </form>
      )}

      {/* Books / Authors Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        <button type="button" onClick={() => { setLibraryTab('books'); setSelectedAuthor(null); }} className={`min-h-[44px] rounded-xl text-sm font-semibold ${libraryTab === 'books' && !selectedAuthor ? 'bg-[var(--accent-emerald)] text-white' : 'text-[var(--text-secondary)]'}`}>စာအုပ်အားလုံး ({books.length})</button>
        <button type="button" onClick={() => setLibraryTab('authors')} className={`min-h-[44px] rounded-xl text-sm font-semibold ${libraryTab === 'authors' ? 'bg-[var(--accent-emerald)] text-white' : 'text-[var(--text-secondary)]'}`}>စာရေးဆရာများ ({authors.length})</button>
      </div>
      {selectedAuthor && (
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => { setSelectedAuthor(null); setLibraryTab('authors'); }} className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm">← စာရေးဆရာများ</button>
          <h2 className="font-display text-lg font-semibold truncate">{selectedAuthor}</h2>
        </div>
      )}
      {libraryTab === 'authors' && !selectedAuthor ? (
        <div className="space-y-2">
          {authors.length === 0 ? <p className="text-sm text-[var(--text-muted)]">{t.library.emptyLibrary}</p> : authors.map(({name, list}) => (
            <button key={name} type="button" onClick={() => { setSelectedAuthor(name); setLibraryTab('books'); }} className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left hover:bg-[var(--bg-surface-muted)]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-emerald-soft)] font-display text-lg font-bold text-[var(--accent-emerald)]">{name.slice(0, 1)}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{name}</span><span className="block text-xs text-[var(--text-muted)]">{list.length} books</span></span>
              <span className="text-[var(--text-muted)]">›</span>
            </button>
          ))}
        </div>
      ) : (<>
      {/* Search + Sort Controls */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.library.searchPlaceholder}
            className="w-full min-h-[44px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-emerald)]"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          aria-label="Sort books"
          className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm"
        >
          <option value="recent">{t.library.sortRecent}</option>
          <option value="added">{t.library.sortAdded}</option>
          <option value="title">{t.library.sortTitle}</option>
          <option value="progress">{t.library.sortProgress}</option>
        </select>
      </div>

      {/* Interactive Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilterScope('all')}
          className={`min-h-[40px] rounded-full px-4 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            filterScope === 'all'
              ? 'bg-[var(--accent-emerald)] text-white'
              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
          }`}
        >
          {t.common.all} ({books.length})
        </button>

        <button
          type="button"
          onClick={() => setFilterScope('favorites')}
          className={`min-h-[40px] rounded-full px-4 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            filterScope === 'favorites'
              ? 'bg-[var(--accent-emerald)] text-white'
              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
          }`}
        >
          {t.common.favorites}
        </button>

        <button
          type="button"
          onClick={() => setFilterScope('completed')}
          className={`min-h-[40px] rounded-full px-4 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            filterScope === 'completed'
              ? 'bg-[var(--accent-emerald)] text-white'
              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
          }`}
        >
          {t.common.completed}
        </button>

        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterScope(`cat:${cat}`)}
            className={`min-h-[40px] rounded-full px-4 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              filterScope === `cat:${cat}`
                ? 'bg-[var(--accent-emerald)] text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            {cat}
          </button>
        ))}

        {collections.map((col) => (
          <div key={col.id} className="inline-flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setFilterScope(`col:${col.id}`)}
              className={`min-h-[40px] rounded-l-xl px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                filterScope === `col:${col.id}`
                  ? 'bg-[var(--accent-gold)] text-black'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
              }`}
            >
              {col.name}
            </button>
            <button
              type="button"
              onClick={() => {
                if (filterScope === `col:${col.id}`) setFilterScope('all');
                void removeCollection(col.id);
              }}
              aria-label={`Delete collection ${col.name}`}
              className="min-h-[40px] rounded-r-xl border border-l-0 border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[var(--text-muted)] hover:text-red-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Book Grid or Empty State */}
      {books.length === 0 ? (
        <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <h2 className="font-display text-xl font-semibold">{t.library.emptyLibrary}</h2>
          <p className="mt-2 mx-auto max-w-md text-sm text-[var(--text-secondary)]">
            {t.library.emptyLibraryDesc}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" />
              <span>{t.common.importBook}</span>
            </button>
            <button
              type="button"
              onClick={() => void importStarterBook()}
              className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
              <span>{t.home.loadSampleBook}</span>
            </button>
          </div>
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
          {t.library.emptyFilter}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
          {filteredBooks.map((book) => {
            const pct = Math.round(positions[book.id]?.percentage ?? 0);
            return (
              <article key={book.id} className="min-w-0">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => openBookReader(book.id)}
                    className="block w-full text-left"
                    aria-label={book.title}
                  >
                    <BookCover
                      coverDataUrl={book.coverDataUrl}
                      title={book.title}
                      author={book.author}
                      className="w-full aspect-[2/3] rounded-2xl shadow-[var(--shadow-card)] hover:opacity-95 transition-opacity"
                    />
                  </button>
                  <span className="absolute right-2 top-2 rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-black shadow">
                    EPUB
                  </span>
                  <button
                    type="button"
                    onClick={() => void toggleFavorite(book.id)}
                    aria-label={t.common.favorites}
                    className="absolute left-2 top-2 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm"
                  >
                    <Heart
                      className={`h-4 w-4 ${book.favorite ? 'fill-current text-[var(--accent-gold)]' : ''}`}
                    />
                  </button>
                  {pct > 0 && (
                    <div className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden rounded-b-2xl bg-black/30">
                      <div
                        className="h-full bg-[var(--accent-emerald)]"
                        style={{width: `${Math.min(100, pct)}%`}}
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openBookReader(book.id)}
                  className="mt-2 block w-full text-left"
                >
                  <h3 className="font-display text-sm font-semibold leading-snug line-clamp-2">
                    {book.title}
                  </h3>
                </button>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{book.author}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="truncate text-[11px] text-[var(--text-muted)] font-mono-num">
                    {book.category} · {formatBytes(book.fileSize)}
                    {pct > 0 ? ` · ${pct}%` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedBook(book)}
                    aria-label={t.library.bookDetails}
                    className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
                  >
                    <Info className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      </>)}
      {/* Local Storage Info Notice */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4 text-xs text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">{t.library.storageBannerTitle}</p>
        <p className="mt-1 leading-relaxed">{t.library.storageBannerBody}</p>
      </div>

      <BookDetailsModal book={selectedBook} onClose={() => setSelectedBook(null)} />
    </div>
  );
};
