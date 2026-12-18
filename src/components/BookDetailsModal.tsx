import React, {useState} from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Heart,
  Trash2,
  X,
} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {formatBytes} from '../services/tts/naraCatalog';
import type {BookRecord} from '../types/library';
import {BookCover} from './BookCover';

interface Props {
  book: BookRecord | null;
  onClose: () => void;
}

export const BookDetailsModal: React.FC<Props> = ({book, onClose}) => {
  const {
    t,
    positions,
    collections,
    toggleFavorite,
    toggleCompleted,
    updateBookCategory,
    toggleBookCollection,
    removeBook,
    exportBookEpub,
    openBookReader,
  } = useApp();

  const [categoryInput, setCategoryInput] = useState(book?.category || '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!book) return null;

  const pos = positions[book.id];
  const progressPct = pos ? Math.round(pos.percentage) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.library.bookDetails}
    >
      <div className="w-full sm:max-w-xl max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-lg font-semibold">{t.library.bookDetails}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-5">
          <BookCover
            coverDataUrl={book.coverDataUrl}
            title={book.title}
            author={book.author}
            className="w-32 h-48 shrink-0 mx-auto sm:mx-0"
          />
          <div className="flex-1 min-w-0">
            <h3 className="font-display text-xl font-semibold leading-snug">{book.title}</h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {t.common.by} {book.author}
            </p>
            <p className="mt-2 text-xs text-[var(--text-muted)] font-mono-num">
              {book.language.toUpperCase()} · {book.spineCount} {t.common.chapters} ·{' '}
              {formatBytes(book.fileSize)} · {progressPct}%
            </p>
            {book.description && (
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] line-clamp-4">
                {book.description}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openBookReader(book.id);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-emerald-hover)]"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>{t.common.openReader}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleFavorite(book.id)}
                className={`inline-flex items-center gap-2 min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
                  book.favorite
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${book.favorite ? 'fill-current text-[var(--accent-gold)]' : ''}`}
                  aria-hidden="true"
                />
                <span>{t.common.favorites}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleCompleted(book.id)}
                className={`inline-flex items-center gap-2 min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
                  book.completed
                    ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {book.completed ? t.library.markInProgress : t.library.markCompleted}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 space-y-4">
          <div>
            <label
              htmlFor="book-category-input"
              className="block text-xs font-medium text-[var(--text-muted)] mb-1.5"
            >
              {t.library.categoryLabel}
            </label>
            <div className="flex gap-2">
              <input
                id="book-category-input"
                type="text"
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-emerald)]"
              />
              <button
                type="button"
                onClick={() => void updateBookCategory(book.id, categoryInput)}
                className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
              >
                {t.common.save}
              </button>
            </div>
          </div>

          {collections.length > 0 && (
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
                {t.library.collections}
              </p>
              <div className="flex flex-wrap gap-2">
                {collections.map((col) => {
                  const active = book.collections.includes(col.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => void toggleBookCollection(book.id, col.id)}
                      className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                          : 'border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]'
                      }`}
                    >
                      {col.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => void exportBookEpub(book.id)}
              className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--bg-surface-muted)]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{t.library.exportEpub}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-red-500/30 px-3.5 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.common.remove}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-red-600 dark:text-red-400">
                  {t.library.removeBookConfirm}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void removeBook(book.id);
                    onClose();
                  }}
                  className="min-h-[40px] rounded-xl bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                >
                  {t.common.confirm}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium"
                >
                  {t.common.cancel}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
