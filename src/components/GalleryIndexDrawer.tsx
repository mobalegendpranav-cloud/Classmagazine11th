import { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { ARTWORKS } from '../data/artworks';
import { getArtworkPreviewUrl } from '../gallery/artworkGenerator';

interface GalleryIndexDrawerProps {
  open: boolean;
  onClose: () => void;
  onWalkToArtwork: (index: number) => void;
  onInspectArtwork: (index: number) => void;
}

export function GalleryIndexDrawer({
  open,
  onClose,
  onWalkToArtwork,
  onInspectArtwork,
}: GalleryIndexDrawerProps) {
  const previews = useMemo(
    () => (open ? ARTWORKS.map((art) => getArtworkPreviewUrl(art)) : []),
    [open],
  );

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exhibition catalogue"
      className="fixed inset-0 z-40 flex justify-end bg-[#171513]/45"
      onClick={onClose}
    >
      <aside
        className="relative h-full w-full max-w-md bg-[#f7f4ee] text-[#1c1917] shadow-2xl border-l border-[#dfd8cc] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#e4ddd1]">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#787168]">
              Permanent Collection
            </p>
            <h2 className="mt-0.5 font-serif text-2xl font-medium text-[#1c1917]">
              Exhibition Catalogue
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close catalogue"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#4d4740] transition-colors hover:bg-[#e8e1d5] focus-visible:outline-2 focus-visible:outline-[#1c1917] cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={1.6} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#e8e1d5] px-6">
          {ARTWORKS.map((artwork, index) => (
            <div key={artwork.id} className="py-4 flex items-center gap-4 group">
              <button
                type="button"
                onClick={() => onInspectArtwork(index)}
                aria-label={`Inspect ${artwork.title}`}
                className="h-16 w-16 shrink-0 overflow-hidden bg-[#eae4d9] border border-[#d6cfc2] flex items-center justify-center p-1 transition-transform duration-150 group-hover:scale-[1.03] cursor-pointer"
              >
                <img
                  src={previews[index]}
                  alt={artwork.title}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain"
                />
              </button>

              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-[0.14em] text-[#8a8278] tabular-nums">
                  {artwork.catalogueNo} · {index % 2 === 0 ? 'Inner Wall' : 'Outer Wall'}
                </div>
                <button
                  type="button"
                  onClick={() => onWalkToArtwork(index)}
                  className="mt-0.5 block w-full text-left font-serif text-lg font-medium text-[#1c1917] truncate hover:underline underline-offset-4 cursor-pointer"
                >
                  {artwork.title}
                </button>
                <div className="text-xs text-[#645d55] truncate">
                  {artwork.artist}, {artwork.year}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onWalkToArtwork(index)}
                aria-label={`Walk to ${artwork.title}`}
                className="shrink-0 min-h-10 px-3 py-1.5 text-xs font-medium text-[#2c2824] border border-[#d4ccbe] rounded-sm transition-colors hover:bg-[#1c1917] hover:text-[#f7f4ee] hover:border-[#1c1917] whitespace-nowrap cursor-pointer"
              >
                Visit
              </button>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
