import { describe, expect, it } from 'vitest';
import { PAGE_TURNS, heading } from './frames-headings.mjs';

// `pnpm frames:check` (#4): each motion's heading names the frames its rows cover. One run records 60 rAF gaps; the
// Page Turns forward and back rows each join PAGE_TURNS runs, so their heading counts PAGE_TURNS × 60 frames.

describe('frames:check headings', () => {
  it('says 120 frames for the Page Turns forward and back while PAGE_TURNS is 2, and 60 for the Opening and Cover Turn', () => {
    expect(PAGE_TURNS).toBe(2);
    expect(heading('forward')).toContain('rAF gaps over 120 frames');
    expect(heading('back')).toContain('rAF gaps over 120 frames');
    expect(heading('opening')).toContain('rAF gaps over 60 frames');
    expect(heading('cover')).toContain('rAF gaps over 60 frames');
  });
});
