import { useEffect } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MAGAZINE_CONFIG, MagazineBookData } from '../data/magazineBooks';
import { formatSpreadRange, getSpreadCount } from '../gallery/bookMath';

interface BookReaderOverlayProps {
  book: MagazineBookData;
  spreadIndex: number;
  isNightMode?: boolean;
  onPrevSpread: () => void;
  onNextSpread: () => void;
  onCloseReaderView: () => void;
  onStepBack: () => void;
}

/**
 * Clean, high-contrast full-screen HTML editorial reader mode toggled from
 * inside 3D Book Mode for effortless reading of long student essays & stories.
 * Automatically adapts to Day and Night Gallery Modes.
 */
export function BookReaderOverlay({
  book,
  spreadIndex,
  isNightMode = false,
  onPrevSpread,
  onNextSpread,
  onCloseReaderView,
  onStepBack,
}: BookReaderOverlayProps) {
  const totalPages = book.pages.length;
  const maxSpread = getSpreadCount(totalPages) - 1;
  const leftPage = book.pages[spreadIndex * 2];
  const rightPage = book.pages[spreadIndex * 2 + 1];

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseReaderView();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrevSpread();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNextSpread();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onCloseReaderView, onPrevSpread, onNextSpread]);

  const renderPageColumn = (page: typeof leftPage, key: string) => {
    if (!page) return null;
    return (
      <article key={key} className="flex flex-col">
        <div
          className={`flex items-center justify-between text-[11px] uppercase tracking-[0.16em] border-b pb-3 ${
            isNightMode
              ? 'text-[#9e9689] border-[#292c36]'
              : 'text-[#7c7368] border-[#dfd7c9]'
          }`}
        >
          <span>{page.runningHeader}</span>
          <span className="tabular-nums">
            Page {String(page.pageNumber).padStart(2, '0')}
          </span>
        </div>

        {page.title && (
          <header className="mt-7">
            <h2
              className={`font-serif text-3xl sm:text-4xl font-semibold leading-[1.14] tracking-tight [text-wrap:balance] ${
                isNightMode ? 'text-[#f5f0e6]' : 'text-[#0d0d0d]'
              }`}
            >
              {page.title}
            </h2>
            {page.subtitle && (
              <p
                className={`mt-2.5 font-serif italic text-lg sm:text-xl ${
                  isNightMode ? 'text-[#c4bcb0]' : 'text-[#4d453d]'
                }`}
              >
                {page.subtitle}
              </p>
            )}
            {page.author && (
              <p
                className={`mt-3 text-xs uppercase tracking-[0.12em] ${
                  isNightMode ? 'text-[#9c9487]' : 'text-[#685f54]'
                }`}
              >
                {page.author}
              </p>
            )}
            <div
              className={`mt-5 h-px w-16 ${
                isNightMode ? 'bg-[#3d414f]' : 'bg-[#c6bdb0]'
              }`}
            />
          </header>
        )}

        <div
          className={`mt-6 space-y-5 font-serif text-[18px] sm:text-[19px] leading-[1.82] ${
            isNightMode ? 'text-[#e3ddd2]' : 'text-[#181818]'
          }`}
        >
          {page.paragraphs.map((paragraph, idx) => (
            <div key={idx}>
              {page.pullQuote && idx === 1 && (
                <blockquote
                  className={`my-7 py-5 border-y font-serif italic text-xl sm:text-2xl leading-relaxed ${
                    isNightMode
                      ? 'border-[#292c36] text-[#f3d49b]'
                      : 'border-[#dfd7c9] text-[#1a1714]'
                  }`}
                >
                  {page.pullQuote}
                </blockquote>
              )}
              <p
                className={
                  idx === 0 && page.dropCap
                    ? `first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-serif first-letter:text-6xl first-letter:font-semibold first-letter:leading-[0.82] ${
                        isNightMode
                          ? 'first-letter:text-[#f5f0e6]'
                          : 'first-letter:text-[#0d0d0d]'
                      }`
                    : undefined
                }
              >
                {paragraph}
              </p>
            </div>
          ))}
        </div>
      </article>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${book.shortLabel} reader view`}
      data-testid="book-reader-overlay"
      className={`fixed inset-0 z-50 flex flex-col ${
        isNightMode
          ? 'bg-[#14161b] text-[#f2ece2]'
          : 'bg-[#f4efe6] text-[#181818]'
      }`}
    >
      {/* Top reader bar */}
      <div
        className={`flex items-center justify-between gap-4 px-5 sm:px-10 py-4 border-b ${
          isNightMode
            ? 'border-[#262a33] bg-[#14161b]'
            : 'border-[#dfd7c8] bg-[#f4efe6]'
        }`}
      >
        <div className="min-w-0">
          <p
            className={`text-[11px] uppercase tracking-[0.16em] truncate ${
              isNightMode ? 'text-[#9e9689]' : 'text-[#756c61]'
            }`}
          >
            {MAGAZINE_CONFIG.title} · {book.plaqueLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onCloseReaderView}
            className={`inline-flex min-h-10 items-center gap-2 px-3.5 py-2 text-xs font-medium border rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              isNightMode
                ? 'text-[#f2ece2] border-[#313643] hover:bg-[#20242e]'
                : 'text-[#24201c] border-[#d2c9ba] hover:bg-[#e8e1d5]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>3D Book</span>
          </button>

          <button
            type="button"
            onClick={onStepBack}
            aria-label="Step back to gallery"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer ${
              isNightMode
                ? 'text-[#c2b9aa] hover:bg-[#232732]'
                : 'text-[#4a433b] hover:bg-[#e8e1d5]'
            }`}
          >
            <X className="h-5 w-5" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Two-column archival magazine spread */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-10 lg:px-16 py-8 sm:py-12">
        <div className="mx-auto max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          {renderPageColumn(leftPage, `left-${leftPage?.pageNumber}`)}
          {renderPageColumn(rightPage, `right-${rightPage?.pageNumber}`)}
        </div>
      </div>

      {/* Bottom spread controls */}
      <div
        className={`flex items-center justify-between gap-4 px-5 sm:px-10 py-4 border-t ${
          isNightMode
            ? 'border-[#262a33] bg-[#14161b]'
            : 'border-[#dfd7c8] bg-[#f4efe6]'
        }`}
      >
        <button
          type="button"
          onClick={onPrevSpread}
          disabled={spreadIndex <= 0}
          aria-label="Previous spread"
          className={`inline-flex min-h-11 items-center gap-2 px-4 py-2 text-xs sm:text-sm border rounded-sm transition-colors disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap cursor-pointer ${
            isNightMode
              ? 'text-[#f2ece2] border-[#313643] hover:bg-[#20242e]'
              : 'text-[#24201c] border-[#d2c9ba] hover:bg-[#e8e1d5]'
          }`}
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={1.6} />
          <span>Previous Page</span>
        </button>

        <span
          className={`text-xs sm:text-sm tabular-nums whitespace-nowrap ${
            isNightMode ? 'text-[#aba395]' : 'text-[#665d53]'
          }`}
        >
          {formatSpreadRange(spreadIndex, totalPages)}
        </span>

        <button
          type="button"
          onClick={onNextSpread}
          disabled={spreadIndex >= maxSpread}
          aria-label="Next spread"
          className={`inline-flex min-h-11 items-center gap-2 px-4 py-2 text-xs sm:text-sm border rounded-sm transition-colors disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap cursor-pointer ${
            isNightMode
              ? 'text-[#f2ece2] border-[#313643] hover:bg-[#20242e]'
              : 'text-[#24201c] border-[#d2c9ba] hover:bg-[#e8e1d5]'
          }`}
        >
          <span>Next Page</span>
          <ChevronRight className="h-4 w-4" strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}
