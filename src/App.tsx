/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Minus,
  Moon,
  Plus,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ARTWORKS, ArtworkData } from './data/artworks';
import {
  MAGAZINE_CONFIG,
  MAGAZINE_SECTIONS,
  MagazineBookData,
  MagazineSectionId,
  getMagazineBookById,
} from './data/magazineBooks';
import { ANSH_CONFIG, ANSH_SCRIPT } from './data/anshScript';
import {
  GallerySceneEngine,
  GalleryThemeMode,
  GalleryViewMode,
} from './gallery/GalleryScene';
import { BookSpreadState } from './gallery/BookPedestal';
import {
  RING_CONFIG,
  getAdjacentArtworkIndex,
  shortestAngleDelta,
} from './gallery/ringMath';
import {
  BOOK_ZOOM_CONFIG,
  formatSpreadRange,
  getSpreadCount,
  stepSpreadIndex,
} from './gallery/bookMath';
import { stepDialogueIndex } from './gallery/characterMath';
import { AmbientGalleryAudio } from './audio/ambientAudio';
import {
  ANSH_VOICE_SETTINGS,
  applyPronunciationMap,
  selectBestIndianVoice,
} from './audio/voiceUtils';
import { ArtworkModal } from './components/ArtworkModal';
import { BookReaderOverlay } from './components/BookReaderOverlay';
import { AnshDialogueCard } from './components/AnshDialogueCard';
import { WelcomeOverlay } from './components/WelcomeOverlay';

function shouldAutostartGallery(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const initialAutostart = useMemo(() => shouldAutostartGallery(), []);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GallerySceneEngine | null>(null);
  const audioRef = useRef<AmbientGalleryAudio | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);

  const [welcomeVisible, setWelcomeVisible] = useState(!initialAutostart);
  const [introSwooping, setIntroSwooping] = useState(false);
  const [isOpeningIntro, setIsOpeningIntro] = useState(false);

  const [focusedArtwork, setFocusedArtwork] = useState<ArtworkData | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hoveredArtwork, setHoveredArtwork] = useState<ArtworkData | null>(null);
  const [hoveredBook, setHoveredBook] = useState<MagazineBookData | null>(null);
  const [hoveredCharacter, setHoveredCharacter] = useState(false);
  const [hoveredEditorial, setHoveredEditorial] = useState(false);
  const [editorialFocused, setEditorialFocused] = useState(false);
  const [bookState, setBookState] = useState<BookSpreadState | null>(null);
  const [bookZoom, setBookZoom] = useState(1.0);
  const [readerViewOpen, setReaderViewOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<GalleryThemeMode>('day');

  // Ansh Editorial Host conversation state
  const [anshActive, setAnshActive] = useState(false);
  const [anshLineIndex, setAnshLineIndex] = useState(0);
  const [anshVoiceEnabled, setAnshVoiceEnabled] = useState(false);
  const [anshSpeaking, setAnshSpeaking] = useState(false);
  const [anshModelKind, setAnshModelKind] = useState<'procedural' | 'glb'>('procedural');

  // Ambient Web Audio soundscape toggle (starts muted cleanly until Enter Gallery / toggle)
  const [musicEnabled, setMusicEnabled] = useState(false);

  const [hasMoved, setHasMoved] = useState(false);
  const [cameraTheta, setCameraTheta] = useState<number>(RING_CONFIG.initialTheta);
  const [viewMode, setViewMode] = useState<GalleryViewMode>('walking');

  const isNight = themeMode === 'night';

  const stopSpeech = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors in restricted environments
      }
    }
    setAnshSpeaking(false);
  }, []);

  // Wait for speechSynthesis voices to load and select the best Indian English (en-IN) voice
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;

    const refreshVoices = () => {
      try {
        const voices = synth.getVoices();
        if (voices.length > 0) {
          selectedVoiceRef.current = selectBestIndianVoice(voices);
        }
      } catch {
        // Ignore restricted speechSynthesis environments
      }
    };

    refreshVoices();
    synth.addEventListener?.('voiceschanged', refreshVoices);
    const prevHandler = synth.onvoiceschanged;
    synth.onvoiceschanged = refreshVoices;

    return () => {
      synth.removeEventListener?.('voiceschanged', refreshVoices);
      if (synth.onvoiceschanged === refreshVoices) {
        synth.onvoiceschanged = prevHandler ?? null;
      }
    };
  }, []);

  const callbacksRef = useRef({
    onFocusChange: (artwork: ArtworkData | null) => {
      setFocusedArtwork(artwork);
      if (artwork) {
        setViewMode('focused');
      } else {
        setViewMode((prev) => (prev === 'focused' ? 'walking' : prev));
      }
    },
    onInspectArtwork: (idx: number) => {
      setSelectedIndex(idx);
    },
    onHoverArtwork: (art: ArtworkData | null) => {
      setHoveredArtwork(art);
    },
    onHoverBook: (book: MagazineBookData | null) => {
      setHoveredBook(book);
    },
    onBookModeChange: (nextBook: BookSpreadState | null) => {
      setBookState(nextBook);
      if (nextBook) {
        setViewMode('book');
      } else {
        setReaderViewOpen(false);
        setBookZoom(1.0);
        setViewMode((prev) => (prev === 'book' ? 'walking' : prev));
      }
    },
    onBookZoomChange: (zoom: number) => {
      setBookZoom(zoom);
    },
    onPageTurnSound: (direction: 1 | -1) => {
      audioRef.current?.playPageTurnSfx(direction);
    },
    onHoverCharacter: (hovered: boolean) => {
      setHoveredCharacter(hovered);
    },
    onCharacterModeChange: (active: boolean) => {
      setAnshActive(active);
      if (active) {
        setAnshLineIndex(0);
        setViewMode('character');
      } else {
        stopSpeech();
        setIsOpeningIntro(false);
        setViewMode((prev) => (prev === 'character' ? 'walking' : prev));
      }
    },
    onHoverEditorial: (hovered: boolean) => {
      setHoveredEditorial(hovered);
    },
    onEditorialFocusChange: (focused: boolean) => {
      setEditorialFocused(focused);
      if (focused) {
        setViewMode('editorial');
      } else {
        setViewMode((prev) => (prev === 'editorial' ? 'walking' : prev));
      }
    },
    onIntroComplete: () => {
      setIntroSwooping(false);
    },
    onFirstMove: () => {
      setHasMoved(true);
    },
    onCameraUpdate: (theta: number, mode: GalleryViewMode) => {
      setCameraTheta(Math.round(theta * 1000) / 1000);
      setViewMode(mode);
    },
  });

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audio = new AmbientGalleryAudio();
    audioRef.current = audio;

    const engine = new GallerySceneEngine(
      mount,
      {
        onFocusChange: (art, idx) => {
          void idx;
          callbacksRef.current.onFocusChange(art);
        },
        onInspectArtwork: (idx) => callbacksRef.current.onInspectArtwork(idx),
        onHoverArtwork: (art) => callbacksRef.current.onHoverArtwork(art),
        onHoverBook: (book) => callbacksRef.current.onHoverBook(book),
        onBookModeChange: (nextBook) =>
          callbacksRef.current.onBookModeChange(nextBook),
        onBookZoomChange: (zoom) => callbacksRef.current.onBookZoomChange(zoom),
        onPageTurnSound: (dir) => callbacksRef.current.onPageTurnSound(dir),
        onHoverCharacter: (hovered) =>
          callbacksRef.current.onHoverCharacter(hovered),
        onCharacterModeChange: (active) =>
          callbacksRef.current.onCharacterModeChange(active),
        onCharacterModelReady: (kind) => setAnshModelKind(kind),
        onHoverEditorial: (hovered) =>
          callbacksRef.current.onHoverEditorial(hovered),
        onEditorialFocusChange: (focused) =>
          callbacksRef.current.onEditorialFocusChange(focused),
        onIntroComplete: () => callbacksRef.current.onIntroComplete(),
        onFirstMove: () => callbacksRef.current.onFirstMove(),
        onCameraUpdate: (theta, mode) =>
          callbacksRef.current.onCameraUpdate(theta, mode),
      },
      { startAtIntroBackdrop: !initialAutostart },
    );
    engineRef.current = engine;

    return () => {
      stopSpeech();
      audio.dispose();
      audioRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [initialAutostart, stopSpeech]);

  // Sync Day / Night lighting theme with the 3D scene smoothly
  useEffect(() => {
    engineRef.current?.setThemeMode(themeMode);
  }, [themeMode]);

  // Sync Ansh speaking animation & gentle ambient music ducking
  useEffect(() => {
    engineRef.current?.setCharacterSpeaking(anshActive && anshSpeaking);
    audioRef.current?.setDucked(anshActive && anshSpeaking);
  }, [anshActive, anshSpeaking]);

  // Trigger boyish Indian-accent SpeechSynthesis (with PRONUNCIATION_MAP) + visual gestures
  useEffect(() => {
    if (!anshActive) {
      stopSpeech();
      return;
    }

    const currentLine = ANSH_SCRIPT[anshLineIndex];
    if (!currentLine) return;

    stopSpeech();
    setAnshSpeaking(true);

    const visualDurationMs = Math.max(
      4200,
      Math.min(7600, currentLine.text.length * 52),
    );

    const canSpeak =
      anshVoiceEnabled &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined';

    if (canSpeak) {
      try {
        const synth = window.speechSynthesis;
        if (!selectedVoiceRef.current) {
          selectedVoiceRef.current = selectBestIndianVoice(synth.getVoices());
        }
        // Apply phonetic dictionary ONLY to spoken audio (visible card text stays unchanged)
        const spokenText = applyPronunciationMap(currentLine.text);
        const utterance = new SpeechSynthesisUtterance(spokenText);
        if (selectedVoiceRef.current) {
          utterance.voice = selectedVoiceRef.current;
          utterance.lang = selectedVoiceRef.current.lang || ANSH_VOICE_SETTINGS.lang;
        } else {
          utterance.lang = ANSH_VOICE_SETTINGS.lang;
        }
        utterance.pitch = ANSH_VOICE_SETTINGS.pitch;
        utterance.rate = ANSH_VOICE_SETTINGS.rate;
        utterance.onend = () => {
          if (speakTimerRef.current !== null) {
            window.clearTimeout(speakTimerRef.current);
            speakTimerRef.current = null;
          }
          setAnshSpeaking(false);
        };
        utterance.onerror = () => {
          if (speakTimerRef.current !== null) {
            window.clearTimeout(speakTimerRef.current);
            speakTimerRef.current = null;
          }
          setAnshSpeaking(false);
        };
        synth.speak(utterance);

        // Safety fallback timer in case headless/OS browser has no speech backend
        speakTimerRef.current = window.setTimeout(() => {
          setAnshSpeaking(false);
        }, visualDurationMs + 2200);

        return () => {
          stopSpeech();
        };
      } catch {
        // Fallback to visual speaking cadence if speechSynthesis fails
      }
    }

    speakTimerRef.current = window.setTimeout(() => {
      setAnshSpeaking(false);
    }, visualDurationMs);

    return () => {
      stopSpeech();
    };
  }, [anshActive, anshLineIndex, anshVoiceEnabled, stopSpeech]);

  // Pause 3D render loop whenever full-screen lightbox or HTML Reader View covers canvas
  useEffect(() => {
    engineRef.current?.setPaused(selectedIndex !== null || readerViewOpen);
  }, [selectedIndex, readerViewOpen]);

  const handleToggleTheme = useCallback(() => {
    setThemeMode((prev) => (prev === 'day' ? 'night' : 'day'));
  }, []);

  const handleToggleMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const nowPlaying = audio.toggle();
    setMusicEnabled(nowPlaying);
    if (!nowPlaying) {
      stopSpeech();
    }
  }, [stopSpeech]);

  const handleEnterGallery = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.ensureContext();
      audio.setMuted(false);
      const started = audio.start();
      setMusicEnabled(started);
    }
    setAnshVoiceEnabled(true);
    setWelcomeVisible(false);
    setIntroSwooping(true);
    setIsOpeningIntro(true);
    engineRef.current?.playIntroSwoop();
  }, []);

  const handleSkipWelcome = useCallback(() => {
    audioRef.current?.ensureContext();
    setWelcomeVisible(false);
    setIntroSwooping(false);
    setIsOpeningIntro(false);
    engineRef.current?.skipIntro();
  }, []);

  const handleSkipActiveIntro = useCallback(() => {
    stopSpeech();
    setIntroSwooping(false);
    setIsOpeningIntro(false);
    engineRef.current?.skipIntro();
  }, [stopSpeech]);

  const handleAnshNext = useCallback(() => {
    const { nextIndex, finished } = stepDialogueIndex(
      anshLineIndex,
      'next',
      ANSH_SCRIPT.length,
    );
    if (finished) {
      stopSpeech();
      engineRef.current?.exitCharacterMode();
    } else {
      setAnshLineIndex(nextIndex);
    }
  }, [anshLineIndex, stopSpeech]);

  const handleAnshReplay = useCallback(() => {
    stopSpeech();
    setAnshLineIndex(0);
    // Re-trigger visual/voice cadence even if already on line 0
    if (anshLineIndex === 0) {
      window.setTimeout(() => setAnshSpeaking(true), 20);
    }
  }, [anshLineIndex, stopSpeech]);

  const handleAnshClose = useCallback(() => {
    stopSpeech();
    engineRef.current?.exitCharacterMode();
  }, [stopSpeech]);

  const handleToggleAnshVoice = useCallback(() => {
    setAnshVoiceEnabled((prev) => !prev);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedIndex(null);
  }, []);

  const handlePrevArtwork = useCallback(() => {
    setSelectedIndex((prev) => {
      const nextIdx =
        prev === null ? 0 : getAdjacentArtworkIndex(prev, -1, ARTWORKS.length);
      engineRef.current?.focusArtworkByIndex(nextIdx, true);
      return nextIdx;
    });
  }, []);

  const handleNextArtwork = useCallback(() => {
    setSelectedIndex((prev) => {
      const nextIdx =
        prev === null ? 0 : getAdjacentArtworkIndex(prev, 1, ARTWORKS.length);
      engineRef.current?.focusArtworkByIndex(nextIdx, true);
      return nextIdx;
    });
  }, []);

  const handleJumpToSection = useCallback((sectionId: MagazineSectionId) => {
    setSelectedIndex(null);
    setReaderViewOpen(false);
    engineRef.current?.jumpToSection(sectionId);
  }, []);

  const handleBookPrevPage = useCallback(() => {
    if (readerViewOpen && bookState) {
      const prevSpread = stepSpreadIndex(
        bookState.spreadIndex,
        -1,
        bookState.totalPages,
      );
      if (prevSpread !== bookState.spreadIndex) {
        audioRef.current?.playPageTurnSfx(-1);
      }
      engineRef.current?.setActiveBookSpread(prevSpread);
    } else {
      engineRef.current?.turnActiveBookPage(-1);
    }
  }, [readerViewOpen, bookState]);

  const handleBookNextPage = useCallback(() => {
    if (readerViewOpen && bookState) {
      const nextSpread = stepSpreadIndex(
        bookState.spreadIndex,
        1,
        bookState.totalPages,
      );
      if (nextSpread !== bookState.spreadIndex) {
        audioRef.current?.playPageTurnSfx(1);
      }
      engineRef.current?.setActiveBookSpread(nextSpread);
    } else {
      engineRef.current?.turnActiveBookPage(1);
    }
  }, [readerViewOpen, bookState]);

  const handleBookZoomIn = useCallback(() => {
    engineRef.current?.adjustBookZoom(BOOK_ZOOM_CONFIG.step);
  }, []);

  const handleBookZoomOut = useCallback(() => {
    engineRef.current?.adjustBookZoom(-BOOK_ZOOM_CONFIG.step);
  }, []);

  const handleBookZoomReset = useCallback(() => {
    engineRef.current?.resetBookZoom();
  }, []);

  const handleExitBookMode = useCallback(() => {
    setReaderViewOpen(false);
    engineRef.current?.exitBookMode();
  }, []);

  // Determine which magazine section the camera is currently closest to for subtle nav underline
  const activeSectionId: MagazineSectionId = useMemo(() => {
    if (anshActive || editorialFocused) return 'editorial';
    if (bookState) return bookState.bookId;
    let bestId: MagazineSectionId = 'art';
    let bestDist = Infinity;
    for (const sec of MAGAZINE_SECTIONS) {
      const dist = Math.abs(shortestAngleDelta(cameraTheta, sec.targetTheta));
      if (dist < bestDist) {
        bestDist = dist;
        bestId = sec.id;
      }
    }
    return bestId;
  }, [anshActive, editorialFocused, bookState, cameraTheta]);

  const selectedArtwork =
    selectedIndex !== null ? ARTWORKS[selectedIndex] : null;
  const activeBook = bookState ? getMagazineBookById(bookState.bookId) : null;
  const currentAnshLine = ANSH_SCRIPT[anshLineIndex] ?? ANSH_SCRIPT[0];

  const activeMode =
    selectedIndex !== null
      ? 'modal'
      : readerViewOpen
        ? 'reader'
        : introSwooping
          ? 'intro'
          : anshActive
            ? 'character'
            : editorialFocused
              ? 'editorial'
              : bookState
                ? 'book'
                : focusedArtwork
                  ? 'focused'
                  : viewMode;

  const isOverlayOpen = selectedIndex !== null || readerViewOpen || welcomeVisible;
  const showBookBar = bookState !== null && !anshActive && !isOverlayOpen;
  const showAnshDialogue = anshActive && !isOverlayOpen;
  const showEditorialFocusPrompt =
    editorialFocused && !anshActive && bookState === null && !isOverlayOpen;
  const showFocusPrompt =
    focusedArtwork !== null &&
    !editorialFocused &&
    bookState === null &&
    !anshActive &&
    !isOverlayOpen;
  const showCharacterHoverTooltip =
    hoveredCharacter &&
    !anshActive &&
    !editorialFocused &&
    !introSwooping &&
    bookState === null &&
    focusedArtwork === null &&
    !isOverlayOpen;
  const showEditorialHoverTooltip =
    hoveredEditorial &&
    !hoveredCharacter &&
    !anshActive &&
    !editorialFocused &&
    !introSwooping &&
    bookState === null &&
    focusedArtwork === null &&
    !isOverlayOpen;
  const showBookHoverTooltip =
    hoveredBook !== null &&
    !hoveredCharacter &&
    !hoveredEditorial &&
    !anshActive &&
    !editorialFocused &&
    !introSwooping &&
    bookState === null &&
    focusedArtwork === null &&
    !isOverlayOpen;
  const showArtworkHoverCaption =
    hoveredArtwork !== null &&
    hoveredBook === null &&
    !hoveredCharacter &&
    !hoveredEditorial &&
    !anshActive &&
    !editorialFocused &&
    !introSwooping &&
    bookState === null &&
    focusedArtwork === null &&
    !isOverlayOpen;
  const showWalkHint =
    !hasMoved &&
    !introSwooping &&
    !anshActive &&
    !editorialFocused &&
    bookState === null &&
    focusedArtwork === null &&
    hoveredArtwork === null &&
    hoveredBook === null &&
    !hoveredCharacter &&
    !hoveredEditorial &&
    !isOverlayOpen;

  const maxSpread = bookState ? getSpreadCount(bookState.totalPages) - 1 : 0;
  const zoomPercent = Math.round(bookZoom * 100);
  const isBookZoomed = bookZoom > 1.06;

  // Shared translucent Day / Night surface classes (zero backdrop-filter over WebGL)
  const hudSurfaceClass = isNight
    ? 'bg-[#1b1d23]/92 border-[#353946] text-[#f2ece2] shadow-md'
    : 'bg-[#f7f4ee]/94 border-[#d6cec1] text-[#24201c] shadow-sm';

  const dividerClass = isNight
    ? 'text-[#494f60] text-xs select-none'
    : 'text-[#c5bdb0] text-xs select-none';

  return (
    <div
      className={`relative h-full w-full overflow-hidden select-none transition-colors duration-500 ${
        isNight ? 'bg-[#1f2126]' : 'bg-[#e8e4dc]'
      }`}
      data-mode={activeMode}
      data-welcome={welcomeVisible ? 'open' : 'closed'}
      data-theme={themeMode}
      data-music={musicEnabled ? 'on' : 'off'}
      data-camera-theta={cameraTheta.toFixed(3)}
      data-has-moved={hasMoved ? 'true' : 'false'}
      data-focused-id={focusedArtwork?.id ?? ''}
      data-editorial-focused={editorialFocused ? 'true' : 'false'}
      data-hovered-id={hoveredArtwork?.id ?? ''}
      data-hovered-book={hoveredBook?.id ?? ''}
      data-hovered-character={hoveredCharacter ? 'ansh' : ''}
      data-hovered-editorial={hoveredEditorial ? 'true' : 'false'}
      data-ansh-model={anshModelKind}
      data-ansh-line={anshActive ? String(anshLineIndex) : ''}
      data-active-book={bookState?.bookId ?? ''}
      data-book-spread={bookState ? String(bookState.spreadIndex) : ''}
      data-book-zoom={bookZoom.toFixed(2)}
      data-book-turn-progress={
        bookState ? bookState.turnProgress.toFixed(3) : ''
      }
      data-selected-id={selectedArtwork?.id ?? ''}
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
      />

      {/* Minimalist School Magazine Header, Section Jumper & Audio/Theme Toggles */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 sm:gap-x-5 gap-y-1 sm:gap-y-1.5 px-3 sm:px-9 py-2.5 sm:py-6">
        <h1 className="pointer-events-auto order-1 flex items-baseline gap-2.5 whitespace-nowrap shrink-0">
          <span
            className={`font-serif text-base sm:text-xl font-semibold tracking-[0.05em] sm:tracking-[0.06em] transition-colors duration-500 ${
              isNight ? 'text-[#f4efe6]' : 'text-[#1c1917]'
            }`}
          >
            {MAGAZINE_CONFIG.title}
          </span>
          <span
            className={`hidden sm:inline text-xs font-normal tracking-[0.06em] transition-colors duration-500 ${
              isNight ? 'text-[#8e887d]' : 'text-[#6d655b]'
            }`}
            aria-hidden="true"
          >
            —
          </span>
          <span
            className={`hidden sm:inline font-serif italic text-base transition-colors duration-500 ${
              isNight ? 'text-[#c9c0b2]' : 'text-[#5a534a]'
            }`}
          >
            {MAGAZINE_CONFIG.edition}
          </span>
        </h1>

        <nav
          aria-label="Magazine sections"
          className="pointer-events-auto order-3 sm:order-2 w-full sm:w-auto sm:ml-auto flex items-center justify-between sm:justify-start gap-1.5 sm:gap-7"
        >
          {MAGAZINE_SECTIONS.map((section) => {
            const isActive = activeSectionId === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => handleJumpToSection(section.id)}
                className={`relative min-h-8 sm:min-h-9 py-0.5 sm:py-1 text-[11px] sm:text-xs tracking-wider sm:tracking-[0.08em] uppercase transition-colors duration-300 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 ${
                  isNight
                    ? isActive
                      ? 'text-[#f7f2e8] font-medium focus-visible:outline-[#f4efe6]'
                      : 'text-[#aba396] hover:text-[#f7f2e8] focus-visible:outline-[#f4efe6]'
                    : isActive
                      ? 'text-[#181512] font-medium focus-visible:outline-[#1c1917]'
                      : 'text-[#5b5349] hover:text-[#181512] focus-visible:outline-[#1c1917]'
                }`}
              >
                {section.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-[1.5px] transition-all duration-300 ${
                    isNight ? 'bg-[#f4c97e]' : 'bg-[#1c1917]'
                  } ${isActive ? 'opacity-100' : 'opacity-0'}`}
                />
              </button>
            );
          })}
        </nav>

        <div className="pointer-events-auto order-2 sm:order-3 flex items-center gap-1.5 sm:gap-5 shrink-0">
          {/* Subtle vertical divider on desktop */}
          <span
            aria-hidden="true"
            className={`hidden sm:inline-block h-4 w-px transition-colors duration-500 ${
              isNight ? 'bg-[#3b3f4d]' : 'bg-[#ccc3b5]'
            }`}
          />

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="music-toggle"
              onClick={handleToggleMusic}
              aria-pressed={musicEnabled}
              aria-label={
                musicEnabled ? 'Mute ambient gallery music' : 'Play ambient gallery music'
              }
              title={
                musicEnabled ? 'Ambient Music On (click to mute)' : 'Play Ambient Music'
              }
              className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                isNight
                  ? musicEnabled
                    ? 'border-[#e6be78]/65 bg-[#26241e]/95 text-[#f7cf86] hover:bg-[#312d25] focus-visible:outline-[#f4efe6]'
                    : 'border-[#383d4b] bg-[#1e2128]/90 text-[#b7afa1] hover:bg-[#2a2e38] hover:text-[#f4efe6] focus-visible:outline-[#f4efe6]'
                  : musicEnabled
                    ? 'border-[#b89763] bg-[#efe7d8]/95 text-[#2a231a] hover:bg-[#e5d9c4] focus-visible:outline-[#1c1917]'
                    : 'border-[#d4cbbe] bg-[#f7f4ee]/85 text-[#5b5349] hover:bg-[#ebe4d7] hover:text-[#1c1917] focus-visible:outline-[#1c1917]'
              }`}
            >
              {musicEnabled ? (
                <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.7} />
              ) : (
                <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.7} />
              )}
            </button>

            <button
              type="button"
              data-testid="theme-toggle"
              onClick={handleToggleTheme}
              aria-label={isNight ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              title={isNight ? 'Day Gallery Mode' : 'Night Gallery Mode'}
              className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                isNight
                  ? 'border-[#383d4b] bg-[#1e2128]/90 text-[#f5cb7d] hover:bg-[#2a2e38] focus-visible:outline-[#f4efe6]'
                  : 'border-[#d4cbbe] bg-[#f7f4ee]/85 text-[#3b352e] hover:bg-[#ebe4d7] focus-visible:outline-[#1c1917]'
              }`}
            >
              {isNight ? (
                <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.7} />
              ) : (
                <Moon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.7} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Book Mode Minimal Bottom Bar with Closer Zoom Controls */}
      {showBookBar && bookState && (
        <div
          data-testid="book-mode-bar"
          className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-20px)] flex flex-col items-center gap-2"
        >
          {isBookZoomed && (
            <p
              className={`pointer-events-none px-3.5 py-1 border text-[11px] tracking-[0.02em] transition-colors duration-300 ${hudSurfaceClass}`}
            >
              Drag to pan across the page • Scroll or press − to zoom out
            </p>
          )}
          <div
            className={`flex items-center gap-0.5 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 sm:py-2 border transition-colors duration-500 ${hudSurfaceClass}`}
          >
            <button
              type="button"
              onClick={handleBookPrevPage}
              disabled={bookState.spreadIndex <= 0}
              aria-label="Previous Page"
              className={`inline-flex min-h-10 items-center gap-1 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs tracking-[0.02em] transition-colors disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap cursor-pointer ${
                isNight
                  ? 'text-[#f2ece2] hover:bg-[#242832]'
                  : 'text-[#24201c] hover:bg-[#eae3d7]'
              }`}
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span className="hidden lg:inline">Previous Page</span>
              <span className="lg:hidden">Prev</span>
            </button>

            <span className={dividerClass} aria-hidden="true">
              |
            </span>

            <span
              className={`px-1.5 sm:px-2 text-[11px] sm:text-xs tabular-nums whitespace-nowrap transition-colors duration-500 ${
                isNight ? 'text-[#beb6a8]' : 'text-[#595147]'
              }`}
            >
              <span className="hidden md:inline">
                {formatSpreadRange(bookState.spreadIndex, bookState.totalPages)}
              </span>
              <span className="md:hidden">
                {`${bookState.spreadIndex * 2 + 1}–${Math.min(bookState.totalPages, bookState.spreadIndex * 2 + 2)} / ${bookState.totalPages}`}
              </span>
            </span>

            <span className={dividerClass} aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={handleBookNextPage}
              disabled={bookState.spreadIndex >= maxSpread}
              aria-label="Next Page"
              className={`inline-flex min-h-10 items-center gap-1 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs tracking-[0.02em] transition-colors disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap cursor-pointer ${
                isNight
                  ? 'text-[#f2ece2] hover:bg-[#242832]'
                  : 'text-[#24201c] hover:bg-[#eae3d7]'
              }`}
            >
              <span className="hidden lg:inline">Next Page</span>
              <span className="lg:hidden">Next</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>

            <span className={dividerClass} aria-hidden="true">
              |
            </span>

            {/* Closer Book Zoom Controls */}
            <div className="inline-flex items-center gap-0.5" aria-label="Book zoom controls">
              <button
                type="button"
                data-testid="book-zoom-out"
                onClick={handleBookZoomOut}
                disabled={bookZoom <= BOOK_ZOOM_CONFIG.minZoom + 0.01}
                aria-label="Zoom Out"
                title="Zoom Out (-)"
                className={`inline-flex h-9 w-8 items-center justify-center transition-colors disabled:opacity-35 disabled:pointer-events-none cursor-pointer ${
                  isNight
                    ? 'text-[#f2ece2] hover:bg-[#242832]'
                    : 'text-[#24201c] hover:bg-[#eae3d7]'
                }`}
              >
                <Minus className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                data-testid="book-zoom-reset"
                onClick={handleBookZoomReset}
                aria-label="Reset Book Zoom"
                title="Reset Zoom (0)"
                className={`inline-flex min-h-9 items-center px-1.5 text-[11px] sm:text-xs tabular-nums transition-colors cursor-pointer ${
                  isNight
                    ? 'text-[#d9b87c] hover:bg-[#242832]'
                    : 'text-[#4c453c] hover:bg-[#eae3d7]'
                }`}
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                data-testid="book-zoom-in"
                onClick={handleBookZoomIn}
                disabled={bookZoom >= BOOK_ZOOM_CONFIG.maxZoom - 0.01}
                aria-label="Zoom In"
                title="Zoom In (+)"
                className={`inline-flex h-9 w-8 items-center justify-center transition-colors disabled:opacity-35 disabled:pointer-events-none cursor-pointer ${
                  isNight
                    ? 'text-[#f2ece2] hover:bg-[#242832]'
                    : 'text-[#24201c] hover:bg-[#eae3d7]'
                }`}
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
            </div>

            <span className={dividerClass} aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={() => setReaderViewOpen(true)}
              aria-label="Toggle Reader View"
              className={`inline-flex min-h-10 items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs tracking-[0.02em] transition-colors whitespace-nowrap cursor-pointer ${
                isNight
                  ? 'text-[#f2ece2] hover:bg-[#242832]'
                  : 'text-[#24201c] hover:bg-[#eae3d7]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span className="hidden lg:inline">Reader View</span>
              <span className="lg:hidden">Reader</span>
            </button>

            <span className={dividerClass} aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={handleExitBookMode}
              aria-label="Step Back"
              className={`inline-flex min-h-10 items-center px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs tracking-[0.02em] transition-colors whitespace-nowrap cursor-pointer ${
                isNight
                  ? 'text-[#c2b9aa] hover:bg-[#242832] hover:text-[#f7f2e8]'
                  : 'text-[#595147] hover:bg-[#eae3d7] hover:text-[#181512]'
              }`}
            >
              <span className="hidden sm:inline">Step Back</span>
              <span className="sm:hidden">Back</span>
              <span
                className={`hidden md:inline ml-1 ${
                  isNight ? 'text-[#847d72]' : 'text-[#8c8378]'
                }`}
              >
                (Esc)
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Subtle Skip Intro button during the cinematic opening camera swoop */}
      {introSwooping && !welcomeVisible && (
        <button
          type="button"
          data-testid="swoop-skip-intro-btn"
          onClick={handleSkipActiveIntro}
          className={`fixed bottom-6 right-6 z-30 inline-flex min-h-10 items-center gap-2 border px-4 py-2 text-xs uppercase tracking-[0.12em] transition-colors cursor-pointer ${hudSurfaceClass}`}
        >
          <FastForward className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Skip Intro</span>
        </button>
      )}

      {/* Editorial Board Focus Mode Hint */}
      <div
        data-testid="editorial-focus-hint"
        aria-live="polite"
        aria-hidden={!showEditorialFocusPrompt}
        className={`pointer-events-none fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 w-max max-w-[92vw] transition-opacity duration-300 ${
          showEditorialFocusPrompt ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p
          className={`px-4 sm:px-5 py-2 sm:py-2.5 border text-[11px] sm:text-[13px] leading-snug tracking-[0.01em] text-center transition-colors duration-500 ${hudSurfaceClass}`}
        >
          Editorial Foreword • Drag to look gently • Scroll or press Esc to step back
        </p>
      </div>

      {/* Artwork Focus Mode Hint (Two-Step Artwork Inspection Preserved) */}
      <div
        data-testid="focus-hint"
        aria-live="polite"
        aria-hidden={!showFocusPrompt}
        className={`pointer-events-none fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 w-max max-w-[92vw] transition-opacity duration-300 ${
          showFocusPrompt ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p
          className={`px-4 sm:px-5 py-2 sm:py-2.5 border text-[11px] sm:text-[13px] leading-snug tracking-[0.01em] text-center transition-colors duration-500 ${hudSurfaceClass}`}
        >
          Click painting again for details • Scroll or press Esc to step back
        </p>
      </div>

      {/* Ansh Editorial Host Guided Introduction Card */}
      {showAnshDialogue && currentAnshLine && (
        <AnshDialogueCard
          line={currentAnshLine}
          lineIndex={anshLineIndex}
          totalLines={ANSH_SCRIPT.length}
          isNightMode={isNight}
          voiceEnabled={anshVoiceEnabled}
          isSpeaking={anshSpeaking}
          showSkipIntro={isOpeningIntro}
          onNext={handleAnshNext}
          onReplay={handleAnshReplay}
          onToggleVoice={handleToggleAnshVoice}
          onSkipIntro={handleSkipActiveIntro}
          onClose={handleAnshClose}
        />
      )}

      {/* Editorial Board Hover Tooltip */}
      <div
        data-testid="editorial-hover-tooltip"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] transition-opacity duration-200 ${
          showEditorialHoverTooltip ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`px-5 py-2.5 border text-center whitespace-nowrap truncate transition-colors duration-500 ${hudSurfaceClass}`}
        >
          <span className="text-xs sm:text-[13px] font-medium tracking-[0.03em]">
            Editorial Foreword — Click to read
          </span>
        </div>
      </div>

      {/* Character Hover Tooltip ("Click to talk with Ansh") */}
      <div
        data-testid="character-hover-tooltip"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] transition-opacity duration-200 ${
          showCharacterHoverTooltip ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`px-5 py-2.5 border text-center whitespace-nowrap truncate transition-colors duration-500 ${hudSurfaceClass}`}
        >
          <span className="text-xs sm:text-[13px] font-medium tracking-[0.03em]">
            {ANSH_CONFIG.hoverPrompt}
          </span>
        </div>
      </div>

      {/* Book Hover Tooltip ("Click to read Articles" / "Click to read Stories") */}
      <div
        data-testid="book-hover-tooltip"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] transition-opacity duration-200 ${
          showBookHoverTooltip ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {hoveredBook && (
          <div
            className={`px-5 py-2.5 border text-center whitespace-nowrap truncate transition-colors duration-500 ${hudSurfaceClass}`}
          >
            <span className="text-xs sm:text-[13px] font-medium tracking-[0.03em]">
              Click to read {hoveredBook.shortLabel}
            </span>
          </div>
        )}
      </div>

      {/* Artwork Hover Caption */}
      <div
        aria-live="polite"
        className={`pointer-events-none fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] transition-opacity duration-200 ${
          showArtworkHoverCaption ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {hoveredArtwork && (
          <div
            className={`px-5 py-2.5 border text-center whitespace-nowrap truncate transition-colors duration-500 ${hudSurfaceClass}`}
          >
            <span className="font-serif text-base font-medium">
              {hoveredArtwork.title}
            </span>
            <span
              className={`mx-2 ${isNight ? 'text-[#716b63]' : 'text-[#9b9388]'}`}
              aria-hidden="true"
            >
              —
            </span>
            <span
              className={`text-xs ${isNight ? 'text-[#bbb3a5]' : 'text-[#59524a]'}`}
            >
              {hoveredArtwork.artist}
            </span>
          </div>
        )}
      </div>

      {/* Subtle Initial Navigation Hint */}
      <div
        data-testid="navigation-hint"
        aria-hidden={!showWalkHint}
        className={`pointer-events-none fixed bottom-5 sm:bottom-7 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] transition-opacity duration-700 ${
          showWalkHint ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p
          className={`px-4 sm:px-5 py-2.5 border text-xs sm:text-[13px] tracking-[0.02em] text-center whitespace-nowrap transition-colors duration-500 ${hudSurfaceClass}`}
        >
          <span className="hidden sm:inline">
            Scroll or use ↑↓ to walk • Click any artwork or reading book to inspect
          </span>
          <span className="sm:hidden">
            Swipe to walk • Tap any artwork or book
          </span>
        </p>
      </div>

      {/* Optional Full-Screen Editorial HTML Reader View */}
      {readerViewOpen && activeBook && bookState && (
        <BookReaderOverlay
          book={activeBook}
          spreadIndex={bookState.spreadIndex}
          isNightMode={isNight}
          onPrevSpread={handleBookPrevPage}
          onNextSpread={handleBookNextPage}
          onCloseReaderView={() => setReaderViewOpen(false)}
          onStepBack={handleExitBookMode}
        />
      )}

      {/* Fullscreen Artwork Inspection Lightbox */}
      {selectedArtwork && selectedIndex !== null && (
        <ArtworkModal
          artwork={selectedArtwork}
          currentIndex={selectedIndex}
          totalCount={ARTWORKS.length}
          onClose={handleCloseModal}
          onPrev={handlePrevArtwork}
          onNext={handleNextArtwork}
        />
      )}

      {/* Minimalist Editorial Welcome Overlay */}
      <WelcomeOverlay
        visible={welcomeVisible}
        isNightMode={isNight}
        onEnterGallery={handleEnterGallery}
        onSkipIntro={handleSkipWelcome}
      />
    </div>
  );
}
