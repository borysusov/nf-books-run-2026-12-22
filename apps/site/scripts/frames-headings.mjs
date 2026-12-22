// The per-motion headings `pnpm frames:check` prints (#4), apart from that top-level script so a test can import them.

export const RUNS = 3; // runs of each motion per Book and size: one stall can be chance, the same one three times is not
export const PAGE_TURNS = 2; // forward, then as many back: a short run of each, after the Cover Turn
export const FRAMES = 60; // rAF gaps one run of a motion records

const MOTIONS = {
  opening: 'Opening: a tap on a Shelf Cover',
  cover: 'Cover Turn: ArrowRight on a closed Book',
  forward: `Page Turns forward: ${PAGE_TURNS} ArrowRight after the Cover Turn, the longest gap of any and their frames added`,
  back: `Page Turns back: ${PAGE_TURNS} ArrowLeft after those, the longest gap of any and their frames added`,
};

/** The motions, in the order frames:check prints them. */
export const MOTION_KEYS = Object.keys(MOTIONS);

/** The frames one row of `motion` covers: the Page Turns rows join PAGE_TURNS runs of FRAMES each. */
export const recorded = (motion) => (motion === 'forward' || motion === 'back' ? FRAMES * PAGE_TURNS : FRAMES);

/** The heading over `motion`'s rows, naming the frames they cover. */
export const heading = (motion) =>
  `${MOTIONS[motion]}; rAF gaps over ${recorded(motion)} frames, ${RUNS} runs per Book`;
