import React, {useState} from 'react';
import {BookOpen} from 'lucide-react';

interface Props {
  coverDataUrl: string | null;
  title: string;
  author: string;
  className?: string;
}

export const BookCover: React.FC<Props> = ({coverDataUrl, title, author, className = ''}) => {
  const [failed, setFailed] = useState(false);

  if (coverDataUrl && !failed) {
    return (
      <div
        className={`relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] ${className}`}
      >
        <img
          src={coverDataUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-gradient-to-br from-[#0E6B4E] via-[#0B533C] to-[#073627] p-3 text-[#FBFBF8] ${className}`}
    >
      <div className="flex items-center justify-between opacity-75">
        <BookOpen className="h-4 w-4 text-[#D8B254]" aria-hidden="true" />
        <span className="h-px flex-1 mx-2 bg-[#D8B254]/40" />
      </div>
      <div className="my-auto py-1">
        <p className="font-display text-xs sm:text-sm font-semibold leading-snug line-clamp-3">
          {title}
        </p>
      </div>
      <p className="text-[11px] text-[#D8E8DF]/80 truncate">{author}</p>
    </div>
  );
};
