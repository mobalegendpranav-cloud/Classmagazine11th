/**
 * ============================================================================
 * ARTWORKS CATALOG
 * ============================================================================
 *
 * Replace or extend any entry below to curate your own gallery.
 *
 * - To use your own hosted painting or photograph, simply add an `imageUrl`
 *   string (e.g., `imageUrl: '/images/my-painting.jpg'`).
 * - When `imageUrl` is omitted, the gallery renders a high-resolution,
 *   deterministic procedural fine-art canvas using the `proceduralStyle` key.
 * - Artworks are hung evenly in pairs along the inner and outer curved walls
 *   of the infinite circular ring corridor.
 */

export type FrameStyle = 'black' | 'oak';

export type AspectPreset = 'portrait' | 'landscape' | 'square';

export type ProceduralStyle =
  | 'bauhaus_vermilion'
  | 'color_field_cobalt'
  | 'de_stijl_grid'
  | 'impressionist_seine'
  | 'brutalist_arc'
  | 'orphic_discs'
  | 'ink_gold_slate'
  | 'organic_terrazzo'
  | 'constructivist_stair'
  | 'botanical_cutout'
  | 'solstice_horizon'
  | 'tectonic_impasto';

export interface ArtworkData {
  id: string;
  catalogueNo: string;
  title: string;
  artist: string;
  year: string;
  medium: string;
  dimensions: string;
  description: string;
  frameStyle: FrameStyle;
  aspectRatio: AspectPreset;
  imageAspect?: number;
  imageUrl?: string;
  proceduralStyle: ProceduralStyle;
  seed: number;
}

export const ARTWORKS: ArtworkData[] = [
  {
    id: 'crimson-bloom-azure-sky',
    catalogueNo: 'GL-01',
    title: 'Crimson Bloom & Azure Sky',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Watercolor, fineliner & pigment marker on paper',
    dimensions: '42 × 30 cm',
    description:
      'Vivid violet strands frame a piercing emerald gaze beneath drifting cerulean clouds, anchored by a bold crimson blossom and expressive brushwork.',
    frameStyle: 'black',
    aspectRatio: 'landscape',
    imageAspect: 1600 / 1146,
    imageUrl: '/artworks/art-01.jpg',
    proceduralStyle: 'bauhaus_vermilion',
    seed: 104,
  },
  {
    id: 'the-radiant-sanctuary',
    catalogueNo: 'GL-02',
    title: 'The Radiant Sanctuary',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Watercolor wash & ink pen on sketchbook paper',
    dimensions: '42 × 30 cm',
    description:
      'Sunlit colonnades of saffron and carmine rise in rhythmic arches behind a haloed figure, balancing architectural perspective with warm hand-inked lines.',
    frameStyle: 'oak',
    aspectRatio: 'landscape',
    imageAspect: 1600 / 1139,
    imageUrl: '/artworks/art-02.jpg',
    proceduralStyle: 'impressionist_seine',
    seed: 218,
  },
  {
    id: 'cheerful-frame-la',
    catalogueNo: 'GL-03',
    title: 'Cheerful Frame ("LA!")',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Alcohol marker & black fineliner on paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Anchored inside a crisp ruled border, playful rose-tinted hair and a bright mustard hoodie pop against generous negative space.',
    frameStyle: 'oak',
    aspectRatio: 'portrait',
    imageAspect: 1130 / 1600,
    imageUrl: '/artworks/art-03.jpg',
    proceduralStyle: 'botanical_cutout',
    seed: 311,
  },
  {
    id: 'study-in-warm-shadow',
    catalogueNo: 'GL-04',
    title: 'Study in Warm Shadow',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Colored pencil & ink outline on textured paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Layered burnt-sienna shading and crisp anatomical linework capture a quiet contemplative pose in rich colored-pencil texture.',
    frameStyle: 'black',
    aspectRatio: 'portrait',
    imageAspect: 1146 / 1600,
    imageUrl: '/artworks/art-04.jpg',
    proceduralStyle: 'tectonic_impasto',
    seed: 427,
  },
  {
    id: 'winter-hoodie-companion',
    catalogueNo: 'GL-05',
    title: 'Winter Hoodie & Companion',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Watercolor wash & ink on cold-press paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Soft cerulean washes and delicate ink hatching frame a lighthearted vignette of a boy and a bright-eyed white kitten tucked inside his collar.',
    frameStyle: 'oak',
    aspectRatio: 'portrait',
    imageAspect: 1130 / 1600,
    imageUrl: '/artworks/art-05.jpg',
    proceduralStyle: 'color_field_cobalt',
    seed: 539,
  },
  {
    id: 'portrait-slate-bandhgala',
    catalogueNo: 'GL-06',
    title: 'Portrait in Slate Bandhgala',
    artist: 'Ansh Gupta',
    year: '2026',
    medium: 'Watercolor & fineliner ink on paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Composed brushwork and delicate contour modeling lend poised stillness to a formal portrait rendered in warm ochre tones and cool slate.',
    frameStyle: 'oak',
    aspectRatio: 'portrait',
    imageAspect: 1141 / 1600,
    imageUrl: '/artworks/art-06.jpg',
    proceduralStyle: 'brutalist_arc',
    seed: 642,
  },
  {
    id: 'crimson-tempest',
    catalogueNo: 'GL-07',
    title: 'Crimson Tempest',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Cross-hatched ink & crimson marker on toned paper',
    dimensions: '24 × 41 cm',
    description:
      'Fierce directional hatching and jagged crimson highlights surge across a tall vertical frame, capturing raw kinetic intensity.',
    frameStyle: 'black',
    aspectRatio: 'portrait',
    imageAspect: 750 / 1280,
    imageUrl: '/artworks/art-07.jpg',
    proceduralStyle: 'ink_gold_slate',
    seed: 753,
  },
  {
    id: 'moment-of-astonishment',
    catalogueNo: 'GL-08',
    title: 'Moment of Astonishment',
    artist: 'Ansh Gupta',
    year: '2026',
    medium: 'Fineliner ink on heavyweight paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Rapid, sweeping pen strokes build wind-swept hair and luminous wide eyes, translating sudden emotion into bold graphic contrast.',
    frameStyle: 'black',
    aspectRatio: 'portrait',
    imageAspect: 1146 / 1600,
    imageUrl: '/artworks/art-08.jpg',
    proceduralStyle: 'constructivist_stair',
    seed: 864,
  },
  {
    id: 'through-the-viewfinder',
    catalogueNo: 'GL-09',
    title: 'Through the Viewfinder',
    artist: 'Ansh Gupta',
    year: '2026',
    medium: 'Black fineliner ink diptych on paper',
    dimensions: '29.7 × 42 cm',
    description:
      'A two-panel ink study contrasting the focused photographer above with an unguarded laugh framed cleanly inside focus brackets below.',
    frameStyle: 'black',
    aspectRatio: 'portrait',
    imageAspect: 1140 / 1600,
    imageUrl: '/artworks/art-09.jpg',
    proceduralStyle: 'de_stijl_grid',
    seed: 971,
  },
  {
    id: 'glistening-eye',
    catalogueNo: 'GL-10',
    title: 'Glistening Eye',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Colored pencil & white highlight on paper',
    dimensions: '34 × 40 cm',
    description:
      'Hundreds of individually layered strokes evoke tactile fur and a luminous sky-blue eye catching light with a single glistening teardrop.',
    frameStyle: 'oak',
    aspectRatio: 'portrait',
    imageAspect: 1375 / 1600,
    imageUrl: '/artworks/art-10.jpg',
    proceduralStyle: 'solstice_horizon',
    seed: 1085,
  },
  {
    id: 'nocturne-in-stark-ink',
    catalogueNo: 'GL-11',
    title: 'Nocturne in Stark Ink',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Brush ink & technical pen on Bristol paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Deep matte-black ink washes surround razor-sharp white negative space, creating dramatic chiaroscuro tension and weight.',
    frameStyle: 'black',
    aspectRatio: 'portrait',
    imageAspect: 1122 / 1600,
    imageUrl: '/artworks/art-11.jpg',
    proceduralStyle: 'ink_gold_slate',
    seed: 1192,
  },
  {
    id: 'blooming-laughter',
    catalogueNo: 'GL-12',
    title: 'Blooming Laughter',
    artist: 'Ansh Gupta',
    year: '2026',
    medium: 'Fineliner pen on sketchbook paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Botanical blossoms unfurl seamlessly out of joyful laughter, weaving delicate petals and fine cross-hatching into a lyrical ink drawing.',
    frameStyle: 'black',
    aspectRatio: 'portrait',
    imageAspect: 1128 / 1600,
    imageUrl: '/artworks/art-12.jpg',
    proceduralStyle: 'botanical_cutout',
    seed: 1307,
  },
  {
    id: 'anatomical-study-chiaroscuro',
    catalogueNo: 'GL-13',
    title: 'Anatomical Study in Chiaroscuro',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Colored pencil, graphite & ink on paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Sculptural shading in warm umber, charcoal, and subtle lavender tones emphasizes three-quarter form and crisp graphic linework.',
    frameStyle: 'oak',
    aspectRatio: 'portrait',
    imageAspect: 1137 / 1600,
    imageUrl: '/artworks/art-13.jpg',
    proceduralStyle: 'organic_terrazzo',
    seed: 1419,
  },
  {
    id: 'cross-hatched-warrior',
    catalogueNo: 'GL-14',
    title: 'Cross-Hatched Warrior',
    artist: 'Student Studio Archive',
    year: '2026',
    medium: 'Black ink pen on cartridge paper',
    dimensions: '29.7 × 42 cm',
    description:
      'Dense parallel hatching and sharp rhythmic ink lines carve dynamic drapery and fierce forward momentum out of stark white paper.',
    frameStyle: 'black',
    aspectRatio: 'portrait',
    imageAspect: 1131 / 1600,
    imageUrl: '/artworks/art-14.jpg',
    proceduralStyle: 'orphic_discs',
    seed: 1523,
  },
];

export function getArtworkPhysicalSize(
  aspect: AspectPreset,
  imageAspect?: number,
): { width: number; height: number } {
  if (imageAspect && imageAspect > 0) {
    if (aspect === 'landscape' || imageAspect >= 1) {
      const width = 2.35;
      return {
        width,
        height: Number((width / imageAspect).toFixed(3)),
      };
    }
    const height = imageAspect < 0.65 ? 2.24 : imageAspect > 0.8 ? 2.08 : 2.18;
    return {
      width: Number((height * imageAspect).toFixed(3)),
      height,
    };
  }

  switch (aspect) {
    case 'landscape':
      return { width: 2.35, height: 1.72 };
    case 'square':
      return { width: 1.92, height: 1.92 };
    case 'portrait':
    default:
      return { width: 1.68, height: 2.18 };
  }
}

export function getArtworkCanvasDimensions(
  aspect: AspectPreset,
  scale = 1,
): { width: number; height: number } {
  switch (aspect) {
    case 'landscape':
      return { width: Math.round(1280 * scale), height: Math.round(936 * scale) };
    case 'square':
      return { width: Math.round(1080 * scale), height: Math.round(1080 * scale) };
    case 'portrait':
    default:
      return { width: Math.round(960 * scale), height: Math.round(1248 * scale) };
  }
}
