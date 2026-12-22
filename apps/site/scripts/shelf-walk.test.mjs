import { describe, expect, it } from 'vitest';
import { shelfWalk } from './shelf-walk.mjs';

// `pnpm frames:check` (#5): the Shelf walk both the Switch cube and the settle measurements take. Given n Books it goes
// ArrowDown from the first Book to the last, then ArrowUp back to the first, each key with the Book it leaves (`at`)
// and the Book it lands on (`to`), Books counted from 1.

describe('frames:check Shelf walk', () => {
  it('given 4 Books, yields ArrowDown 3 times, then ArrowUp 3 times, each with its at → to pair', () => {
    expect([...shelfWalk(4)]).toEqual([
      { key: 'ArrowDown', at: 1, to: 2 },
      { key: 'ArrowDown', at: 2, to: 3 },
      { key: 'ArrowDown', at: 3, to: 4 },
      { key: 'ArrowUp', at: 4, to: 3 },
      { key: 'ArrowUp', at: 3, to: 2 },
      { key: 'ArrowUp', at: 2, to: 1 },
    ]);
  });
});
