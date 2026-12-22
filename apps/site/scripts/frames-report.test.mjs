import { describe, expect, it } from 'vitest';
import { report } from './frames-report.mjs';

// `pnpm frames:check` (#13): the report pairs `main`'s runs with the branch's, row by row, in every section (the
// motions, the Switch cube, the Switch settle). `report(before, after, { base, head })` takes both sides as
// frames-check measures them, `{ motions, cubes, settle }`, and returns `{ lines, exitCode }`: the lines it prints, and
// the exit status of the check. A row that one side has no runs for is printed with "missing on branch" or "missing on
// main", every section is still printed, and the check exits non-zero: a comparison that can pass any change doesn't
// count (ADR-0009).

const run = (longest, stalls = 0) => ({ longest, stalls });
const runs = () => [run(17), run(18), run(17)];
const motion = (books) => ({
  desktop: Array.from({ length: books }, runs),
  phone: Array.from({ length: books }, runs),
});
const pairs = (...ps) => Object.fromEntries(ps.map((p) => [p, runs()]));
const still = (...steps) => Object.fromEntries(steps.map((s) => [s, { moved: 0, changed: 0 }]));

/** Both sides of a two-Book Shelf, the same rows on each. */
const side = () => ({
  motions: { opening: motion(2), cover: motion(2), forward: motion(2), back: motion(2) },
  cubes: { desktop: pairs('1→2', '2→1'), phone: pairs('1→2', '2→1') },
  settle: still('en 1→2', 'en 2→1'),
});

const names = { base: 'aaaaaaa', head: 'bbbbbbb' };
const line = (lines, ...parts) => lines.find((l) => parts.every((p) => l.includes(p)));

describe('frames:check report, a row with no runs on the branch', () => {
  it('prints a motion row whose Book the branch has no runs for as missing on branch, without a crash', () => {
    const before = side();
    const after = side();
    after.motions.opening.desktop = after.motions.opening.desktop.slice(0, 1);
    delete after.motions.cover.phone;
    const { lines } = report(before, after, names);
    const opening = lines.findIndex((l) => /^\s*Opening/.test(l));
    const cover = lines.findIndex((l) => /^\s*Cover Turn/.test(l));
    expect(opening).toBeGreaterThanOrEqual(0);
    expect(cover).toBeGreaterThan(opening);
    const openingRows = lines.slice(opening, cover);
    expect(line(openingRows, 'desktop', 'Book 2', 'missing on branch')).toBeDefined();
    expect(line(openingRows, 'desktop', 'Book 1', 'missing on branch')).toBeUndefined();
    const coverRows = lines.slice(
      cover,
      lines.findIndex((l, i) => i > cover && /^\s*Page Turns forward/.test(l)),
    );
    expect(line(coverRows, 'phone', 'Book 1', 'missing on branch')).toBeDefined();
    expect(line(coverRows, 'phone', 'Book 2', 'missing on branch')).toBeDefined();
  });

  it('prints a Switch cube pair the branch has no runs for as missing on branch', () => {
    const before = side();
    const after = side();
    delete after.cubes.desktop['2→1'];
    const { lines } = report(before, after, names);
    expect(line(lines, 'desktop', 'Books 2→1', 'missing on branch')).toBeDefined();
    expect(line(lines, 'desktop', 'Books 1→2', 'missing on branch')).toBeUndefined();
  });

  it('prints a Switch settle step the branch has no runs for as missing on branch', () => {
    const before = side();
    const after = side();
    delete after.settle['en 2→1'];
    const { lines } = report(before, after, names);
    expect(line(lines, 'en 2→1', 'missing on branch')).toBeDefined();
    expect(line(lines, 'en 1→2', 'missing on branch')).toBeUndefined();
  });
});

describe('frames:check report, a row only on the branch', () => {
  it('prints a motion row, a cube pair and a settle step only the branch has, each marked missing on main', () => {
    const before = side();
    const after = side();
    after.motions.forward.phone.push(runs());
    after.cubes.phone['2→3'] = runs();
    after.settle['en 2→3'] = { moved: 0, changed: 0 };
    const { lines } = report(before, after, names);
    expect(line(lines, 'phone', 'Book 3', 'missing on main')).toBeDefined();
    expect(line(lines, 'phone', 'Books 2→3', 'missing on main')).toBeDefined();
    expect(line(lines, 'en 2→3', 'missing on main')).toBeDefined();
    expect(lines.filter((l) => l.includes('missing on main'))).toHaveLength(3);
  });
});

describe('frames:check report, exit status', () => {
  it('exits 0 when both sides have runs for every row, and marks nothing missing', () => {
    const { lines, exitCode } = report(side(), side(), names);
    expect(exitCode).toBe(0);
    expect(lines.some((l) => l.includes('missing on'))).toBe(false);
  });

  it('exits non-zero on a missing row, after printing every section', () => {
    const before = side();
    const after = side();
    after.motions.opening.desktop = after.motions.opening.desktop.slice(0, 1); // a row in the first section
    const { lines, exitCode } = report(before, after, names);
    expect(exitCode).not.toBe(0);
    // the sections after it are all still printed, down to the last settle step
    expect(line(lines, 'desktop', 'Book 2', 'missing on branch')).toBeDefined();
    expect(lines.some((l) => /^\s*Page Turns back/.test(l))).toBe(true);
    expect(line(lines, 'phone', 'Books 2→1')).toBeDefined();
    expect(line(lines, 'en 2→1')).toBeDefined();
    const missing = lines.findIndex((l) => l.includes('missing on branch'));
    const last = lines.findIndex((l) => l.includes('en 2→1'));
    expect(last).toBeGreaterThan(missing);
  });

  it('exits non-zero when the only missing row is one only the branch has', () => {
    const after = side();
    after.settle['en 2→3'] = { moved: 0, changed: 0 };
    expect(report(side(), after, names).exitCode).not.toBe(0);
  });
});
