import { useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ArtworkData } from '../data/artworks';
import { getArtworkPreviewUrl } from '../gallery/artworkGenerator';

interface ArtworkModalProps {
  artwork: ArtworkData;
  currentIndex: number;
  totalCount: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function ArtworkModal({
  artwork,
  currentIndex,
  totalCount,
  onClose,
  onPrev,
  onNext,
}: ArtworkModalProps) {
  const imageSrc = useMemo(() => getArtworkPreviewUrl(artwork), [artwork]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onPrev, onNext]);

  const frameRingClass =
    artwork.frameStyle === 'oak'
      ? 'border-[#b9966b] shadow-[0_32px_90px_rgba(0,0,0,0.65)]'
      : 'border-[#1d1c1a] shadow-[0_32px_90px_rgba(0,0,0,0.72)]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="artwork-modal-title"
      data-testid="artwork-lightbox"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f0e0d]/92 backdrop-blur-md p-4 sm:p-8 lg:p-12 overflow-y-auto"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close artwork inspection"
        className="fixed top-4 right-4 sm:top-7 sm:right-8 z-50 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#181615]/90 text-[#f5f2eb] transition-colors duration-150 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f2eb] cursor-pointer"
      >
        <X className="h-5 w-5" strokeWidth={1.6} />
      </button>

      <div
        className="relative my-auto w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pt-16 pb-8 lg:py-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lg:col-span-7 flex flex-col items-center justify-center">
          <div
            className={`relative bg-[#f5f2eb] p-3 sm:p-4 border-[10px] sm:border-[12px] ${frameRingClass} max-h-[62vh] lg:max-h-[76vh] flex items-center justify-center`}
          >
            <img
              src={imageSrc}
              alt={`${artwork.title} by ${artwork.artist}`}
              referrerPolicy="no-referrer"
              className="block max-h-[54vh] lg:max-h-[68vh] w-auto max-w-full object-contain select-none"
            />
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col text-[#f5f2eb] max-w-xl mx-auto lg:mx-0">
          <div className="flex items-center gap-2.5 text-xs tracking-[0.16em] uppercase text-[#a8a299] tabular-nums">
            <span>{artwork.catalogueNo}</span>
            <span aria-hidden="true">·</span>
            <span>
              {String(currentIndex + 1).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}
            </span>
          </div>

          <h2
            id="artwork-modal-title"
            className="mt-3 font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-medium leading-[1.12] tracking-tight text-[#faf8f4] [text-wrap:balance]"
          >
            {artwork.title}
          </h2>

          <p className="mt-2.5 text-base sm:text-lg text-[#d6cfc4] font-normal tracking-wide">
            {artwork.artist}, <span className="tabular-nums">{artwork.year}</span>
          </p>

          <div className="my-6 h-px w-full bg-white/12" />

          <p className="text-[15px] sm:text-base leading-[1.75] text-[#d8d3ca] tracking-[0.01em]">
            {artwork.description}
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 text-xs sm:text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#8f897f] shrink-0">Medium</dt>
              <dd className="text-right text-[#e4dfd6]">{artwork.medium}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#8f897f] shrink-0">Dimensions</dt>
              <dd className="text-right text-[#e4dfd6] tabular-nums">{artwork.dimensions}</dd>
            </div>
          </dl>

          <div className="mt-8 flex items-center justify-between gap-4 border-t border-white/12 pt-6">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous artwork"
              className="inline-flex min-h-11 items-center gap-2 px-4 py-2.5 text-sm text-[#e8e3da] border border-white/15 rounded-sm transition-colors duration-150 hover:bg-white/10 hover:border-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f2eb] whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.6} />
              <span>Previous</span>
            </button>

            <span className="hidden sm:inline text-xs text-[#8f897f] whitespace-nowrap">
              Use ← → or Esc
            </span>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next artwork"
              className="inline-flex min-h-11 items-center gap-2 px-4 py-2.5 text-sm text-[#e8e3da] border border-white/15 rounded-sm transition-colors duration-150 hover:bg-white/10 hover:border-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f2eb] whitespace-nowrap cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
