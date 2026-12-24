import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

type PageToken = number | 'ellipsis-left' | 'ellipsis-right';

function buildPageTokens(current: number, total: number): PageToken[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const tokens: PageToken[] = [1];
  const windowStart = Math.max(2, current - 1);
  const windowEnd = Math.min(total - 1, current + 1);

  if (windowStart > 2) {
    tokens.push('ellipsis-left');
  } else {
    for (let p = 2; p < windowStart; p++) tokens.push(p);
  }

  for (let p = windowStart; p <= windowEnd; p++) {
    tokens.push(p);
  }

  if (windowEnd < total - 1) {
    tokens.push('ellipsis-right');
  } else {
    for (let p = windowEnd + 1; p < total; p++) tokens.push(p);
  }

  tokens.push(total);
  return tokens;
}

export function Pagination({ currentPage, totalPages, onPageChange }: PaginationProps) {
  if (totalPages <= 1) return null;

  const tokens = buildPageTokens(currentPage, totalPages);

  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center border border-ink/20 text-ink-lighter transition-colors duration-200 hover:border-ink hover:text-ink disabled:opacity-30 disabled:pointer-events-none"
        aria-label="Trang trước"
      >
        <ChevronLeft size={18} strokeWidth={1.5} />
      </button>

      {tokens.map((token) => {
        if (typeof token !== 'number') {
          return (
            <span
              key={token}
              aria-hidden="true"
              className="w-8 sm:w-9 h-9 sm:h-10 flex items-center justify-center font-mono text-sm text-ink-lighter select-none"
            >
              …
            </span>
          );
        }

        return (
          <button
            key={token}
            type="button"
            onClick={() => onPageChange(token)}
            className={cn(
              'min-w-9 sm:min-w-10 h-9 sm:h-10 px-2 flex items-center justify-center font-mono text-sm transition-colors duration-200',
              token === currentPage
                ? 'bg-ink text-paper'
                : 'border border-ink/20 text-ink-lighter hover:border-ink hover:text-ink'
            )}
            aria-label={`Trang ${token}`}
            aria-current={token === currentPage ? 'page' : undefined}
          >
            {token}
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center border border-ink/20 text-ink-lighter transition-colors duration-200 hover:border-ink hover:text-ink disabled:opacity-30 disabled:pointer-events-none"
        aria-label="Trang sau"
      >
        <ChevronRight size={18} strokeWidth={1.5} />
      </button>
    </nav>
  );
}
