/**
 * ============================================================================
 * ANSH — EDITORIAL HOST CONFIGURATION & EDITABLE DIALOGUE SCRIPT
 * ============================================================================
 *
 * Edit `ANSH_SCRIPT` below to customize or expand everything Ansh says when
 * visitors click on him in the Editorial section of the gallery.
 *
 * Each entry is a single dialogue card line spoken in sequence.
 */

export interface AnshDialogueLine {
  /** Optional short topic tag shown subtly beside Ansh's name */
  topic?: string;
  /** The spoken/displayed line of dialogue */
  text: string;
}

export const ANSH_CONFIG = {
  /** Character display name */
  name: 'Ansh',
  /** Role subtitle shown on floor nameplate and dialogue card */
  role: 'Editorial Host',
  /** Hover prompt shown when pointing at Ansh */
  hoverPrompt: 'Click to talk with Ansh',
  /** Angular position near the start of the Editorial section (radians) */
  theta: 3.98,
  /**
   * Radial offset from ring centerline (+ toward outer wall, - toward inner wall).
   * Placed slightly off-center on the inner side so he never blocks the walking path
   * and stands comfortably opposite the Editorial Foreword wall panel.
   */
  radialOffset: -1.35,
  /** Standing height in meters (tall realistic presence in the 4.2m museum corridor) */
  height: 1.96,
} as const;

export const ANSH_SCRIPT: AnshDialogueLine[] = [
  {
    topic: 'Welcome',
    text: 'Hey there—welcome to the Annual Edition of The Chronicle! I’m Ansh, one of the editors who helped put this gallery together.',
  },
  {
    topic: 'The Curved Gallery',
    text: 'Instead of a flat PDF, we built this curved museum hall so every student painting, photograph, and piece of writing can share the same calm space.',
  },
  {
    topic: 'Reading Pedestals',
    text: 'Along the corridor you’ll find two open hardcover books—one for Articles & Essays and one for Short Stories. Click either book, then grab and drag any page right across the spine to turn it.',
  },
  {
    topic: 'Editorial Note',
    text: 'Right across from where I’m standing is our Editorial Foreword for the Class of 2026—a note on slowing down, looking closely, and making things with care.',
  },
  {
    topic: 'Explore Freely',
    text: 'Try switching to Night Mode or turning on the ambient piano in the top corner whenever you’d like a quieter mood. Take your time exploring!',
  },
];
