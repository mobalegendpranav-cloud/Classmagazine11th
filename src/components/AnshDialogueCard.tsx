import { ChevronRight, FastForward, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { ANSH_CONFIG, AnshDialogueLine } from '../data/anshScript';

interface AnshDialogueCardProps {
  line: AnshDialogueLine;
  lineIndex: number;
  totalLines: number;
  isNightMode: boolean;
  voiceEnabled: boolean;
  isSpeaking: boolean;
  showSkipIntro?: boolean;
  onNext: () => void;
  onReplay: () => void;
  onToggleVoice: () => void;
  onSkipIntro?: () => void;
  onClose: () => void;
}

export function AnshDialogueCard({
  line,
  lineIndex,
  totalLines,
  isNightMode,
  voiceEnabled,
  isSpeaking,
  showSkipIntro = false,
  onNext,
  onReplay,
  onToggleVoice,
  onSkipIntro,
  onClose,
}: AnshDialogueCardProps) {
  const isLastLine = lineIndex >= totalLines - 1;

  const surfaceClass = isNightMode
    ? 'bg-[#1a1c21]/95 border-[#343844] text-[#f4efe6] shadow-xl'
    : 'bg-[#f8f5ef]/96 border-[#d6cec1] text-[#1f1c19] shadow-lg';

  const secondaryBtnClass = isNightMode
    ? 'border-[#333744] text-[#cfc7b8] hover:bg-[#272b35] hover:text-[#f7f2e8]'
    : 'border-[#d6cec1] text-[#554e45] hover:bg-[#ebe4d7] hover:text-[#181512]';

  const primaryBtnClass = isNightMode
    ? 'bg-[#f1c97d] text-[#171614] hover:bg-[#f7d797]'
    : 'bg-[#1f1c19] text-[#f7f4ee] hover:bg-[#35302a]';

  return (
    <section
      data-testid="ansh-dialogue-card"
      aria-label={`Conversation with ${ANSH_CONFIG.name}`}
      className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-24px)] max-w-[660px]"
    >
      <div
        className={`border px-4 sm:px-6 py-4 sm:py-5 transition-colors duration-300 ${surfaceClass}`}
      >
        {/* Top Metadata Row */}
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <span
              className={`font-serif text-base sm:text-lg font-semibold tracking-[0.02em] ${
                isNightMode ? 'text-[#f6f1e8]' : 'text-[#181512]'
              }`}
            >
              {ANSH_CONFIG.name}
            </span>
            <span
              className={`text-[11px] uppercase tracking-[0.11em] truncate ${
                isNightMode ? 'text-[#d9b87c]' : 'text-[#73685c]'
              }`}
            >
              {line.topic ? `${ANSH_CONFIG.role} · ${line.topic}` : ANSH_CONFIG.role}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[11px] tabular-nums tracking-[0.06em] ${
                isNightMode ? 'text-[#9e978b]' : 'text-[#756d63]'
              }`}
            >
              {lineIndex + 1} / {totalLines}
            </span>
            <button
              type="button"
              data-testid="ansh-voice-toggle"
              onClick={onToggleVoice}
              aria-pressed={voiceEnabled}
              aria-label={voiceEnabled ? 'Mute Ansh voice' : 'Enable Ansh voice'}
              title={
                voiceEnabled
                  ? isSpeaking
                    ? 'Speaking — click to mute voice'
                    : 'Voice on — click to mute'
                  : 'Read aloud with browser voice'
              }
              className={`inline-flex h-8 items-center gap-1.5 px-2.5 border text-[11px] tracking-[0.03em] transition-colors cursor-pointer ${
                voiceEnabled
                  ? isNightMode
                    ? 'border-[#e7be75]/60 bg-[#2a271f] text-[#f5ce85]'
                    : 'border-[#b99660] bg-[#efe6d6] text-[#2c251c]'
                  : secondaryBtnClass
              }`}
            >
              {voiceEnabled ? (
                <Volume2 className="h-3.5 w-3.5" strokeWidth={1.7} />
              ) : (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={1.7} />
              )}
              <span className="hidden sm:inline">
                {voiceEnabled ? 'Voice On' : 'Voice'}
              </span>
            </button>
          </div>
        </div>

        {/* Spoken Dialogue Copy */}
        <p
          data-testid="ansh-dialogue-text"
          className={`text-sm sm:text-[15px] leading-relaxed mb-4 ${
            isNightMode ? 'text-[#e8e2d7]' : 'text-[#2b2621]'
          }`}
        >
          {line.text}
        </p>

        {/* Action Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-current/10">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="ansh-replay-btn"
              onClick={onReplay}
              className={`inline-flex min-h-9 items-center gap-1.5 px-3 py-1.5 border text-xs tracking-[0.02em] transition-colors cursor-pointer ${secondaryBtnClass}`}
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>Replay</span>
            </button>

            {showSkipIntro && onSkipIntro ? (
              <button
                type="button"
                data-testid="ansh-skip-intro-btn"
                onClick={onSkipIntro}
                className={`inline-flex min-h-9 items-center gap-1.5 px-3 py-1.5 border text-xs tracking-[0.02em] transition-colors cursor-pointer ${secondaryBtnClass}`}
              >
                <FastForward className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Skip Intro</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="ansh-close-btn"
                onClick={onClose}
                className={`inline-flex min-h-9 items-center gap-1.5 px-3 py-1.5 border text-xs tracking-[0.02em] transition-colors cursor-pointer ${secondaryBtnClass}`}
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Close</span>
                <span className="hidden sm:inline opacity-65">(Esc)</span>
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="ansh-next-btn"
            onClick={onNext}
            className={`inline-flex min-h-9 items-center gap-1.5 px-4 py-1.5 text-xs font-medium tracking-[0.03em] transition-colors cursor-pointer ${primaryBtnClass}`}
          >
            <span>{isLastLine ? 'Finish' : 'Next'}</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>
    </section>
  );
}
