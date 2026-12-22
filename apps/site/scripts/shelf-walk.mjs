// The Shelf walk `pnpm frames:check` takes for the Switch cube and the settle measurements (#5), apart from that
// top-level script so a test can import it.

/**
 * Down the Shelf from the first Book to the last, then back up to the first: every neighbouring pair, both ways.
 * Each step is the key and the Book it leaves (`at`) and lands on (`to`), Books counted from 1.
 */
export function* shelfWalk(count) {
  for (let at = 1; at < count; at++) yield { key: 'ArrowDown', at, to: at + 1 };
  for (let at = count; at > 1; at--) yield { key: 'ArrowUp', at, to: at - 1 };
}
