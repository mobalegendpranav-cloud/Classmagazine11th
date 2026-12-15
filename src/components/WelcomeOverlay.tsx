import { ArrowRight } from 'lucide-react';
import { MAGAZINE_CONFIG } from '../data/magazineBooks';

interface WelcomeOverlayProps {
  visible: boolean;
  isNightMode: boolean;
  onEnterGallery: () => void;
  onSkipIntro: () => void;
}

export function WelcomeOverlay({
  visible,
  isNightMode,
  onEnterGallery,
  onSkipIntro,
}: WelcomeOverlayProps) {
  return (
    <div
      data-testid="welcome-overlay"
      aria-hidden={!visible}
      className={`fixed inset-0 z-50 flex items-center justify-center p-5 sm:p-8 transition-opacity duration-700 ${
        visible
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      } ${
        isNightMode
          ? 'bg-[#17191e]/82'
          : 'bg-[#f4f0e8]/80'
      }`}
    >
      <div
        className={`w-full max-w-[540px] border px-7 sm:px-12 py-10 sm:py-12 text-center transition-all duration-700 ${
          visible ? 'translate-y-0 scale-100' : 'translate-y-3 scale-[0.985]'
        } ${
          isNightMode
            ? 'bg-[#1c1e24]/95 border-[#383d4a] text-[#f4efe6] shadow-2xl'
            : 'bg-[#faf7f2]/96 border-[#d6cec0] text-[#1c1917] shadow-xl'
        }`}
      >
        {/* Quiet Editorial Edition Kicker */}
        <p
          className={`text-[10.5px] sm:text-[11px] uppercase tracking-[0.22em] mb-4 ${
            isNightMode ? 'text-[#d9b87c]' : 'text-[#73695c]'
          }`}
        >
          {MAGAZINE_CONFIG.edition} · Interactive 3D Exhibition
        </p>

        {/* Museum Masthead */}
        <h2
          className={`font-serif text-3xl sm:text-[42px] font-semibold leading-[1.08] tracking-[0.04em] mb-4 ${
            isNightMode ? 'text-[#f8f4ec]' : 'text-[#181512]'
          }`}
        >
          {MAGAZINE_CONFIG.title}
        </h2>

        {/* Hairline Editorial Rule */}
        <div
          aria-hidden="true"
          className={`mx-auto mb-5 h-px w-14 ${
            isNightMode ? 'bg-[#d9b87c]/55' : 'bg-[#1c1917]/25'
          }`}
        />

        {/* Concise Exhibition Subtitle */}
        <p
          className={`mx-auto max-w-[400px] text-sm sm:text-[15px] leading-relaxed mb-8 ${
            isNightMode ? 'text-[#cec6b9]' : 'text-[#524b43]'
          }`}
        >
          Step inside our curved school gallery of student artworks, essays,
          short stories, and a guided welcome with Ansh.
        </p>

        {/* Primary & Secondary Actions */}
        <div className="flex flex-col items-center gap-3.5">
          <button
            type="button"
            data-testid="enter-gallery-btn"
            onClick={onEnterGallery}
            className={`inline-flex min-h-12 items-center justify-center gap-2.5 px-8 py-3 text-xs sm:text-[13px] font-medium uppercase tracking-[0.14em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 ${
              isNightMode
                ? 'bg-[#f1c97d] text-[#171614] hover:bg-[#f7d797] focus-visible:outline-[#f4efe6]'
                : 'bg-[#1c1917] text-[#faf7f2] hover:bg-[#332e29] focus-visible:outline-[#1c1917]'
            }`}
          >
            <span>Enter Gallery</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            data-testid="skip-welcome-btn"
            onClick={onSkipIntro}
            className={`min-h-9 px-3 py-1 text-[11px] uppercase tracking-[0.14em] transition-colors cursor-pointer ${
              isNightMode
                ? 'text-[#a8a093] hover:text-[#f4efe6]'
                : 'text-[#6c645a] hover:text-[#181512]'
            }`}
          >
            Skip Intro &amp; Explore
          </button>
        </div>
      </div>
    </div>
  );
}
