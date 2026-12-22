// What `pnpm frames:check` prints (#13): `main`'s runs paired with the branch's, row by row, in every section, apart
// from that top-level script so a test can import it. A row that only one side has runs for is printed as missing on
// the other, and makes the check fail once every section is printed: a comparison that can pass any change doesn't
// count (ADR-0009).
import { FRAMES, MOTION_KEYS, RUNS, heading, recorded } from './frames-headings.mjs';
import { regressed, throttled } from './regression.mjs';

export const STALL = 25; // ms: a rAF gap longer than this is a dropped frame the eye sees

/** The keys of `a` in order, then those only `b` has. */
const union = (a = {}, b = {}) => [...new Set([...Object.keys(a), ...Object.keys(b)])];

/** The mark of a row that one side has no runs for, or '' when both have. */
const missing = (main, branch) => (!main ? '  ← missing on main' : !branch ? '  ← missing on branch' : '');

/** Every compared row of the motions and the Switch cube: per section a title, the frames one run recorded, the rows. */
function sections(before, after) {
  const motion = (m) => {
    const [b, a] = [before.motions?.[m] ?? {}, after.motions?.[m] ?? {}];
    return union(b, a).flatMap((size) => {
      const [bs, as] = [b[size] ?? [], a[size] ?? []];
      return Array.from({ length: Math.max(bs.length, as.length) }, (_, i) => ({
        label: `${size.padEnd(7)} Book ${i + 1}`,
        main: bs[i]?.length ? bs[i] : undefined,
        branch: as[i]?.length ? as[i] : undefined,
      }));
    });
  };
  const [bc, ac] = [before.cubes ?? {}, after.cubes ?? {}];
  return [
    ...MOTION_KEYS.map((m) => ({ title: heading(m), frames: recorded(m), rows: motion(m) })),
    {
      title: `Switch cube: ArrowDown down the Shelf, then ArrowUp back; rAF gaps over ${FRAMES} frames, ${RUNS} runs per pair`,
      frames: FRAMES,
      rows: union(bc, ac).flatMap((size) =>
        union(bc[size], ac[size]).map((pair) => ({
          label: `${size.padEnd(7)} Books ${pair}`,
          main: bc[size]?.[pair]?.length ? bc[size][pair] : undefined,
          branch: ac[size]?.[pair]?.length ? ac[size][pair] : undefined,
        })),
      ),
    },
  ];
}

/**
 * The lines `frames:check` prints for `before` (`main`) against `after` (the branch), each `{ motions, cubes, settle }`
 * as it measures them, and its exit status: 1 when `main` was throttled (and then only that), or when any row is
 * missing on either side; else 0. "← worse" alone doesn't change it.
 */
export function report(before, after, { base, head }) {
  const runs = (rs, key) => (rs ?? []).map((r) => r[key]).join(' ');
  const all = sections(before, after);
  const lines = [];

  // ADR-0009: when `main` itself drops most frames, the Mac was throttled or busy, and no comparison counts
  const busy = all.flatMap(({ title, frames, rows }) =>
    rows.filter((r) => r.main && throttled(r.main, frames)).map((r) => ({ title, frames, ...r })),
  );
  if (busy.length) {
    lines.push(
      `\nThe Mac was throttled or busy: ${base}'s median run dropped most frames, so these numbers don't count.`,
    );
    for (const { title, frames, label, main } of busy)
      lines.push(`  ${title.split(':')[0]}  ${label}  frames > ${STALL} ms of ${frames}: ${runs(main, 'stalls')}`);
    lines.push('Run it again with nothing else building.');
    return { lines, exitCode: 1 };
  }

  let gaps = 0;
  for (const { title, rows } of all) {
    lines.push(`\n${title} (${base} | ${head})`);
    for (const { label, main: rs, branch: as } of rows) {
      const gap = missing(rs, as);
      if (gap) gaps++;
      const mark = gap || (regressed(rs, as) ? '  ← worse' : '');
      lines.push(
        `  ${label}  longest ms ${runs(rs, 'longest').padEnd(12)} | ${runs(as, 'longest').padEnd(12)}  frames > ${STALL} ms ${runs(rs, 'stalls').padEnd(6)} | ${runs(as, 'stalls')}${mark}`,
      );
    }
  }

  lines.push(
    `\nSwitch: the settled cube face against the curl that takes over, desktop (${base} | ${head}); pass = 0 px`,
  );
  const [bs, as] = [before.settle ?? {}, after.settle ?? {}];
  for (const step of union(bs, as)) {
    const [b, a] = [bs[step], as[step]];
    const gap = missing(b, a);
    if (gap) gaps++;
    const mark = gap || (a.moved > b.moved ? '  ← worse' : '');
    lines.push(
      `  ${step.padEnd(8)} Book moved px ${String(b?.moved ?? '').padEnd(4)} | ${String(a?.moved ?? '').padEnd(4)}  pixels changed ${String(b?.changed ?? '').padEnd(7)} | ${a?.changed ?? ''}${mark}`,
    );
  }

  if (gaps) {
    lines.push(
      `\n${gaps} row${gaps === 1 ? '' : 's'} measured on one side only: the two runs measured different Books or sizes, so the check fails.`,
    );
    return { lines, exitCode: 1 };
  }
  return { lines, exitCode: 0 };
}
