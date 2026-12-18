import React, {useMemo, useState} from 'react';
import {Bookmark, ExternalLink, Highlighter, Trash2} from 'lucide-react';
import {useApp} from '../context/AppContext';

const COLOR_DOTS: Record<string, string> = {
  emerald: '#26AD80',
  gold: '#D8B254',
  sky: '#38BDF8',
  rose: '#FB7185',
};

export const BookmarksPage: React.FC = () => {
  const {
    t,
    books,
    bookmarks,
    highlights,
    openBookReader,
    removeBookmark,
    removeHighlight,
    updateHighlightNote,
  } = useApp();

  const [tab, setTab] = useState<'bookmarks' | 'highlights'>('bookmarks');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold">{t.bookmarks.title}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.bookmarks.subtitle}</p>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
        <button
          type="button"
          onClick={() => setTab('bookmarks')}
          className={`min-h-[40px] rounded-lg px-4 text-xs font-medium transition-colors ${
            tab === 'bookmarks'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
              : 'text-[var(--text-muted)]'
          }`}
        >
          {t.bookmarks.tabBookmarks} ({bookmarks.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('highlights')}
          className={`min-h-[40px] rounded-lg px-4 text-xs font-medium transition-colors ${
            tab === 'highlights'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
              : 'text-[var(--text-muted)]'
          }`}
        >
          {t.bookmarks.tabHighlights} ({highlights.length})
        </button>
      </div>

      {tab === 'bookmarks' ? (
        bookmarks.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
            <Bookmark className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="mt-3 text-sm text-[var(--text-secondary)]">
              {t.bookmarks.emptyBookmarks}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {bookmarks.map((bm) => {
              const book = bookMap.get(bm.bookId);
              return (
                <article
                  key={bm.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[var(--accent-emerald)] truncate">
                      {book?.title || 'Book'} · {bm.chapterTitle}
                    </p>
                    <p className="mt-1.5 text-sm text-[var(--text-secondary)] line-clamp-2">
                      {bm.excerpt}
                    </p>
                    <p className="mt-1 text-[11px] font-mono-num text-[var(--text-muted)]">
                      {new Date(bm.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openBookReader(bm.bookId, bm.cfi)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald-soft)] px-3.5 text-xs font-semibold text-[var(--accent-emerald)] hover:bg-[var(--accent-emerald)] hover:text-white transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{t.bookmarks.jumpToPassage}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeBookmark(bm.id)}
                      aria-label={t.common.delete}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : highlights.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <Highlighter className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-3 text-sm text-[var(--text-secondary)]">
            {t.bookmarks.emptyHighlights}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {highlights.map((hl) => {
            const book = bookMap.get(hl.bookId);
            const isEditing = editingId === hl.id;
            return (
              <article
                key={hl.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{backgroundColor: COLOR_DOTS[hl.color] || COLOR_DOTS.emerald}}
                    />
                    <p className="text-xs font-medium text-[var(--text-muted)] truncate">
                      {book?.title || 'Book'} · {hl.chapterTitle}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono-num text-[var(--text-muted)] shrink-0">
                    {new Date(hl.createdAt).toLocaleDateString()}
                  </span>
                </div>

                <blockquote className="text-sm leading-relaxed font-myanmar">
                  &ldquo;{hl.text}&rdquo;
                </blockquote>

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void updateHighlightNote(hl.id, noteDraft);
                          setEditingId(null);
                        }}
                        className="min-h-[38px] rounded-xl bg-[var(--accent-emerald)] px-3.5 text-xs font-medium text-white"
                      >
                        {t.common.save}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs font-medium"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  hl.note && (
                    <p className="rounded-xl bg-[var(--bg-surface-muted)] p-3 text-xs text-[var(--text-secondary)]">
                      {hl.note}
                    </p>
                  )
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openBookReader(hl.bookId, hl.cfiRange)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald-soft)] px-3 text-xs font-semibold text-[var(--accent-emerald)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{t.bookmarks.jumpToPassage}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(hl.id);
                      setNoteDraft(hl.note || '');
                    }}
                    className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-muted)]"
                  >
                    {t.bookmarks.editNote}
                  </button>

                  <button
                    type="button"
                    onClick={() => void removeHighlight(hl.id)}
                    aria-label={t.common.delete}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[var(--border-subtle)] text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
