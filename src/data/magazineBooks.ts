/**
 * ============================================================================
 * SCHOOL MAGAZINE CONFIGURATION & BOOKS DATA
 * ============================================================================
 *
 * Easily customize the magazine title, section navigation, and all student
 * submissions below.
 *
 * - Edit `MAGAZINE_CONFIG` to update the publication masthead.
 * - Edit `MAGAZINE_BOOKS` to paste in real student Articles, Essays, and
 *   Short Stories. Each book contains an ordered array of `pages` (always an
 *   even number so every open spread has a crisp left and right page).
 */

export type MagazineSectionId = 'art' | 'articles' | 'stories' | 'editorial';

export const MAGAZINE_CONFIG = {
  /** Primary publication title shown top-left */
  title: 'THE CHRONICLE',
  /** Edition label shown alongside the masthead */
  edition: 'Annual Edition',
  /** Academic year printed in subtle page headers */
  academicYear: '2026',
} as const;

export interface MagazineSectionNav {
  id: MagazineSectionId;
  label: string;
  /** Angular position along the circular gallery ring (radians) */
  targetTheta: number;
  /** Optional linked reading book ID */
  bookId?: 'articles' | 'stories';
}

export interface MagazinePageData {
  /** 1-based page number */
  pageNumber: number;
  /** Running section eyebrow printed at top margin */
  runningHeader: string;
  /** Article or story title (set on opening page of each piece; omit on continuation pages) */
  title?: string;
  /** Optional subtitle or deck */
  subtitle?: string;
  /** Student author & grade byline */
  author?: string;
  /** Optional pull-quote highlighted inside the layout */
  pullQuote?: string;
  /** Editorial body paragraphs */
  paragraphs: string[];
  /** Whether the first paragraph should render with an archival drop cap */
  dropCap?: boolean;
}

export interface MagazineBookData {
  id: 'articles' | 'stories';
  /** Short name used in hover tooltips ("Click to read Articles") */
  shortLabel: string;
  /** Plaque line 1 (e.g. "SECTION II — ARTICLES") */
  plaqueLabel: string;
  /** Plaque line 2 subtitle */
  plaqueSubtitle: string;
  /** Hardcover linen binding color (hex) */
  coverColor: string;
  /** Angular position of this pedestal along the curved ring (radians) */
  theta: number;
  /** Radial offset from ring centerline (+ toward outer wall, - toward inner wall) */
  radialOffset: number;
  /** Even-length ordered list of printable magazine pages */
  pages: MagazinePageData[];
}

export const MAGAZINE_SECTIONS: MagazineSectionNav[] = [
  {
    id: 'art',
    label: 'Art & Drawings',
    targetTheta: -0.14,
  },
  {
    id: 'articles',
    label: 'Articles',
    targetTheta: 0.465,
    bookId: 'articles',
  },
  {
    id: 'stories',
    label: 'Stories',
    targetTheta: 2.085,
    bookId: 'stories',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    targetTheta: 3.78,
  },
];

export const EDITORIAL_FOREWORD = {
  kicker: 'SECTION IV — EDITORIAL',
  title: 'On Stillness, Craft, and Curiosity',
  author: 'By the Editorial Board · Class of 2026',
  paragraphs: [
    'Welcome to the Annual Edition of The Chronicle. Across this curved gallery sit twelve months of quiet persistence—studio sketches reworked after sunset, essays argued over library tables, and stories drafted on rainy bus rides home.',
    'Rather than rushing past one another on a scrolling feed, we wanted every painting, essay, and story to share the same calm light. Walk slowly, pause at the reading pedestals, and turn a page.',
  ],
};

export const MAGAZINE_BOOKS: MagazineBookData[] = [
  {
    id: 'articles',
    shortLabel: 'Articles',
    plaqueLabel: 'SECTION II — ARTICLES',
    plaqueSubtitle: 'Essays, Science & Campus Perspectives',
    coverColor: '#22332d',
    theta: 0.56,
    radialOffset: 1.38,
    pages: [
      {
        pageNumber: 1,
        runningHeader: 'THE CHRONICLE · ARTICLES',
        title: 'The Quiet Architecture of Our Library',
        subtitle: 'How natural north light shaped seventy years of afternoon study.',
        author: 'By Maya Chen · Grade 12',
        dropCap: true,
        paragraphs: [
          'Every afternoon at half past three, the clerestory windows along the east reading room throw long trapezoids of pale sunlight across the oak tables. Most of us hurry past them with backpacks heavy with calculus binders, rarely noticing that the room itself was designed to slow our breathing.',
          'When the hall was completed in 1956, the architects insisted on matte lime plaster and acoustic cedar slats rather than glossy tile. Their notebooks—still preserved in the basement archive—describe a space meant to hold forty restless teenagers in voluntary quiet without a single "Silence" sign on the walls.',
          'Spend an hour there before winter exams and you begin to hear how thoughtfully the room absorbs motion. Chair legs whisper rather than scrape; rain on the copper roof softens into a steady metronome.',
        ],
      },
      {
        pageNumber: 2,
        runningHeader: 'SECTION II — ARTICLES',
        pullQuote:
          '“A good room does not demand attention; it gives your attention back to you.”',
        paragraphs: [
          'In an era where nearly every tool we carry competes for our eyes with notifications and badges, an unadorned room becomes a minor miracle. Nothing on the shelves blinks. The oak tables carry decades of faint compass holes and erased pencil notes, quiet evidence that earlier classes wrestled with the very same theorems.',
          'During interviews with twelve seniors this spring, ten named the north window bay as the single place on campus where they still finish a chapter in one sitting. Not because the Wi-Fi is weaker there, though it is, but because the space feels finished and unhurried.',
          'As plans circulate for next year’s wing renovation, perhaps our clearest lesson is already standing around us: preserve the tall glass, keep the honest wood, and leave room for light to cross the floor undisturbed.',
        ],
      },
      {
        pageNumber: 3,
        runningHeader: 'THE CHRONICLE · ARTICLES',
        title: 'Mapping the Courtyard Microclimate',
        subtitle: 'Six months of student-built sensors beneath the courtyard maples.',
        author: 'By Liam Okafor & Priya Nair · Grade 11',
        dropCap: true,
        paragraphs: [
          'Last September, our environmental physics seminar mounted six weatherproof temperature and humidity nodes from the sun-baked south bleachers to the shaded stone bench under the courtyard Japanese maples. We expected a modest difference of two or three degrees.',
          'By late October, the logged data told a much sharper story. On clear afternoons, the shaded stone courtyard stayed up to 6.4 degrees Celsius cooler than the asphalt walkway less than forty paces away, while retaining nearly eighteen percent higher relative moisture.',
          'Even after leaf drop in November, the porous limestone paving moderated sudden overnight frosts compared with the adjacent concrete plaza.',
        ],
      },
      {
        pageNumber: 4,
        runningHeader: 'SECTION II — ARTICLES',
        pullQuote:
          '“Forty paces separate two completely different afternoon climates on our own campus.”',
        paragraphs: [
          'Building the housings in the maker lab taught us more about engineering trade-offs than any textbook chapter. Our first 3D-printed radiation shields warped in September heat; our second generation—stacked matte-white louver rings painted with reflective mineral coat—survived both autumn storms and an inquisitive squirrel.',
          'We shared the full dataset with the grounds committee last month. Three new shade saplings and permeable gravel borders are now penciled into the west quad planting schedule for early spring.',
          'Sometimes science begins not with a distant observatory, but by measuring the air right outside your second-period classroom.',
        ],
      },
      {
        pageNumber: 5,
        runningHeader: 'THE CHRONICLE · ARTICLES',
        title: 'Why Film Cameras Returned to the Darkroom',
        subtitle: 'Thirty-six frames, chemical timers, and the patience of waiting.',
        author: 'By Sofia Lindholm · Grade 12',
        dropCap: true,
        paragraphs: [
          'Four years ago, the photography club darkroom held stacked cardboard boxes and two dusty Beseler enlargers. This term, there is a Tuesday waitlist for developer trays, and the hallway outside smells faintly of stop bath and fixer.',
          'Nobody joins analog club because it is convenient. Rolling 35mm Tri-X onto a steel reel inside a pitch-black changing bag humbles even the most confident photographer. One accidental thumbprint or twenty seconds too long in the tank can erase an entire afternoon walk.',
          'Yet that fragility is precisely what drew twenty-eight students back to silver gelatin prints.',
        ],
      },
      {
        pageNumber: 6,
        runningHeader: 'SECTION II — ARTICLES',
        paragraphs: [
          'When you only have thirty-six exposures in a brass canister, you stop photographing everything and start looking before raising the viewfinder. You notice the angle of a bicycle shadow against brick, or the half-second pause before a friend laughs.',
          'Then comes the quiet theater under the amber safelight: sliding a blank sheet of fiber paper into cool developer and watching highlights, midtones, and grain surface from nothing like a memory arriving on its own schedule.',
          'Several prints from this spring’s darkroom cohort are framed along the curved corridor just outside this pedestal—proof that slow tools still make sharp eyes.',
        ],
      },
      {
        pageNumber: 7,
        runningHeader: 'THE CHRONICLE · ARTICLES',
        title: 'Notes from the Morning Rowing Dock',
        subtitle: 'Five-thirty a.m., river fog, and eight oars moving as one.',
        author: 'By Daniel Alvarez · Grade 10',
        dropCap: true,
        paragraphs: [
          'At five-twenty in the morning, the boathouse floodlights turn river mist into pale silver. Nobody talks much while carrying a sixty-foot eight-oared shell down the ramp; breath hangs white above our shoulders and the oars clack cleanly into their locks.',
          'Rowing is an unusual sport because you face backward the entire race, trusting the coxswain’s voice and the rhythm of the shoulder directly in front of you. When all eight blades catch the water within the same hundredth of a second, the hull lifts effortlessly and the river goes silent underneath.',
        ],
      },
      {
        pageNumber: 8,
        runningHeader: 'SECTION II — ARTICLES',
        paragraphs: [
          'Most mornings, of course, are less poetic than that. Blades splash, hands blister, and our coach’s megaphone echoes across the reeds reminding us to lengthen our recovery before the final thousand meters.',
          'Still, by the time we carry the shell back into its bay and walk up the hill as the sun clears the bell tower, the rest of the school day feels lighter. There is a quiet companionship built in the cold hour before first bell that stays with you long after the oars are racked.',
        ],
      },
    ],
  },
  {
    id: 'stories',
    shortLabel: 'Stories',
    plaqueLabel: 'SECTION III — STORIES',
    plaqueSubtitle: 'Short Fiction & Literary Vignettes',
    coverColor: '#4c2620',
    theta: 2.18,
    radialOffset: -1.38,
    pages: [
      {
        pageNumber: 1,
        runningHeader: 'THE CHRONICLE · STORIES',
        title: 'The Watchmaker’s Attic',
        subtitle: 'A short story in two movements.',
        author: 'By Clara Rossi · Grade 11',
        dropCap: true,
        paragraphs: [
          'Every clock in my grandfather’s upstairs workshop ran four minutes slow, except for a brass marine chronometer inside a mahogany box that refused to run at all. Whenever it rained on Sundays, I climbed the narrow cedar stairs to listen to forty pendulums arguing politely in the dim light.',
          '“Why never set them right?” I asked him once, resting my chin beside a tray of microscopic balance springs.',
          'He adjusted his brass loupe without looking up. “Because four minutes is just enough time to put your coat on properly, and not enough time to invent an excuse.”',
        ],
      },
      {
        pageNumber: 2,
        runningHeader: 'SECTION III — STORIES',
        pullQuote:
          '“Inside the brass case, time did not march—it breathed in tiny copper coils.”',
        paragraphs: [
          'The afternoon we finally opened the silent marine chronometer, dust rose in a pale column through the skylight. Inside lay no broken jewel and no snapped mainspring—only a folded railway stub from 1974 wedged neatly beside the escapement wheel.',
          'My grandfather smiled, lifted the yellowed paper with tweezers, and set it beside my elbow. The instant the paper cleared the brass teeth, the chronometer gave a soft, startled tick, paused as if remembering its name, and began to count the rain.',
          'When I left for school the next morning, all forty clocks were still four minutes slow—and for the first time, I buttoned my coat before opening the door.',
        ],
      },
      {
        pageNumber: 3,
        runningHeader: 'THE CHRONICLE · STORIES',
        title: 'Postcards from the Ferry Terminal',
        author: 'By Ethan Park · Grade 12',
        dropCap: true,
        paragraphs: [
          'The 6:15 commuter ferry always smelled of salt spray, diesel, and burnt cinnamon from the vending kiosk near Gate Two. All autumn, Noor sat on the upper deck bench sketching the lighthouse on the back of unused transfer tickets.',
          'She never signed them. Whenever the boat bumped gently against the timber pilings at Harbor Point, she tucked the finished ticket inside the steel newspaper box beside the exit ramp for whoever reached for the morning paper first.',
          'By November, the station attendant had begun pinning the tiny ink lighthouses behind the glass of his ticket booth—twelve storms, three clear mornings, and one gull caught mid-turn.',
        ],
      },
      {
        pageNumber: 4,
        runningHeader: 'SECTION III — STORIES',
        paragraphs: [
          'On the last Friday before winter break, fog rolled in so thickly that the lighthouse disappeared completely from the upper deck. Noor stared at a blank transfer ticket, pen uncapped, listening to the low foghorn answer from somewhere past the breakwater.',
          'When she stepped off at Harbor Point, the station attendant slid a folded paper cup of hot cider beneath the glass. Taped to its side was a clumsy pencil sketch of the ferryboat itself, drawn in crooked blue ink.',
          '“Figured you ought to see what the harbor looks like from this side,” he said, tapping the glass as the bell rang for the return crossing.',
        ],
      },
      {
        pageNumber: 5,
        runningHeader: 'THE CHRONICLE · STORIES',
        title: 'The Last Train to Cedar Junction',
        author: 'By Amara Mensah · Grade 10',
        dropCap: true,
        paragraphs: [
          'Snow began falling just as the platform lamps flickered amber along Track Four. Inside Car B, only three passengers remained: a cellist guarding her velvet case like a sleeping twin, a retired botanist pressing cedar needles into a field notebook, and Theo, who had missed his stop two towns back while reading.',
          'When the conductor announced a twenty-minute signal delay beside the frozen river trestle, nobody sighed. The heater beneath the seats hummed warmly, and the cellist unlatched her case to tune a single C string.',
        ],
      },
      {
        pageNumber: 6,
        runningHeader: 'SECTION III — STORIES',
        pullQuote:
          '“Between two snowbound towns, a delayed train became the warmest concert hall in the valley.”',
        paragraphs: [
          'First came a low, resonant scale that vibrated through the floorboards. Then, slowly, a melody none of us could quite place—part folk song, part winter lullaby—floated over the hiss of the radiator while snow drifted sideways past the dark windows.',
          'The botanist closed his notebook and tapped time softly on his knee. Theo forgot all about the missed transfer.',
          'When the green signal finally blinked beyond the bridge and the brakes released with a sharp sigh, all three of us rode one extra station past Cedar Junction just to hear the final cadence resolve.',
        ],
      },
      {
        pageNumber: 7,
        runningHeader: 'THE CHRONICLE · STORIES',
        title: 'Paper Lanterns on Elm Street',
        author: 'By Hana Watanabe · Grade 11',
        dropCap: true,
        paragraphs: [
          'Every August, before the new term starts, the neighbors along Elm Street string twenty cream paper lanterns across the maple branches above the sidewalk. My sister and I always claimed the crooked lantern near house number fourteen—the one with a faint watercolor crescent painted along its seam.',
          'From below, the street looked less like a row of brick townhouses and more like an outdoor hallway waiting for a story to begin. Bikes leaned against porch railings, crickets tuned up in the hedges, and everyone spoke a little more gently under the warm paper glow.',
        ],
      },
      {
        pageNumber: 8,
        runningHeader: 'SECTION III — STORIES',
        paragraphs: [
          'This summer, my sister packed her books for college, leaving the ladder resting beside the porch steps. For an hour I hesitated, unsure whether one person could tie the twine taut enough across both maples.',
          'Then Mrs. Alvarez stepped out with a spool of hemp string, and two younger kids from down the block hurried over carrying fresh candles in glass jars. By dusk, all twenty lanterns swayed gently over the sidewalk—including the crooked one with the painted crescent, glowing right where it belonged.',
        ],
      },
    ],
  },
];

/**
 * Helper to fetch a book by ID.
 */
export function getMagazineBookById(
  id: 'articles' | 'stories',
): MagazineBookData {
  return MAGAZINE_BOOKS.find((b) => b.id === id) ?? MAGAZINE_BOOKS[0];
}
