// #7: rerunning `pnpm --filter @books/books placeholders` with nothing changed gives the same files. The only part of
// the output that differed between runs was each Book's `updatedAt` (the seed's clock) in the store documents; the
// image copies came out byte for byte the same. So the seed takes a fixed `updatedAt` (`seed(…, { updatedAt })`, and
// `scripts/seed.ts … --updated-at <iso>` on the command line), and the `placeholders` script passes the one the
// committed placeholder store holds.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BookJson } from '../src/index.ts';
import { DRAFT_KEY, PUBLISHED_KEY, folderStorage, readDraft, readPublished, seed } from '../src/node.ts';

const run = promisify(execFile);
const booksDir = fileURLToPath(new URL('..', import.meta.url));
const seedScript = fileURLToPath(new URL('../scripts/seed.ts', import.meta.url));
const FIXED = '2026-01-02T03:04:05.000Z';

const details = (over: Partial<BookJson> = {}): BookJson => ({
  id: 'b1',
  slug: 'book-one',
  status: 'published',
  language: 'ru',
  title: 'Заглушка',
  titleTranslation: { en: 'Placeholder' },
  description: {},
  previewCount: 1,
  shelfOrder: 0,
  ...over,
});
const svg = (fill: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="200"><rect width="150" height="200" fill="${fill}"/><rect width="20" height="200" fill="#c4572a"/></svg>`;

/** Every file under `dir`, by its path inside it, with its bytes. */
async function files(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const e of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const path = join(e.parentPath, e.name);
    out[relative(dir, path)] = (await readFile(path)).toString('base64');
  }
  return out;
}

const updatedAts = async (store: string) => {
  const content = folderStorage(join(store, 'content'));
  const [published, draft] = [await readPublished(content), await readDraft(content)];
  return [...published.books, ...draft.books].map((b) => b.updatedAt);
};

// CI runners have run sharp's AVIF encoding over 10× slower than locally (#105).
describe('placeholders: a rerun gives the same files', { timeout: 30_000 }, () => {
  let dir: string;
  let originals: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'rerun-'));
    originals = join(dir, 'originals');
    for (const [i, slug] of ['book-one', 'book-two'].entries()) {
      await mkdir(join(originals, slug, 'pages'), { recursive: true });
      await writeFile(
        join(originals, slug, 'book.json'),
        JSON.stringify(details({ id: `b${i + 1}`, slug, shelfOrder: i })),
      );
      for (const [n, fill] of ['#1f5f8b', '#ead9a0', '#6b8e4e'].entries())
        await writeFile(join(originals, slug, 'pages', `0${n}.svg`), svg(fill));
    }
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('seed writes the updatedAt it is given into every Book of both documents', async () => {
    const store = join(dir, 'store');
    await seed(originals, store, { updatedAt: FIXED });
    const all = await updatedAts(store);
    expect(all).toHaveLength(4);
    expect(new Set(all)).toEqual(new Set([FIXED]));
  });

  it('seeding the same Book folders twice with the same updatedAt gives the same files, names and bytes', async () => {
    const [a, b] = [join(dir, 'a'), join(dir, 'b')];
    await seed(originals, a, { updatedAt: FIXED });
    await new Promise((r) => setTimeout(r, 5)); // the clock moves on between the two runs
    await seed(originals, b, { updatedAt: FIXED });
    const [first, second] = [await files(a), await files(b)];
    expect(Object.keys(first)).toContain(join('content', PUBLISHED_KEY));
    expect(Object.keys(first)).toContain(join('content', DRAFT_KEY));
    expect(Object.keys(second).sort()).toEqual(Object.keys(first).sort());
    for (const name of Object.keys(first)) expect(second[name], name).toBe(first[name]);
  });

  it('scripts/seed.ts takes the updatedAt as --updated-at <iso>', async () => {
    const store = join(dir, 'store');
    await run(process.execPath, [seedScript, originals, store, '--updated-at', FIXED], { cwd: booksDir });
    expect(new Set(await updatedAts(store))).toEqual(new Set([FIXED]));
  });
});

describe('the placeholders script', () => {
  it('seeds with a fixed --updated-at, the one the committed placeholder store holds', async () => {
    const pkg = JSON.parse(await readFile(join(booksDir, 'package.json'), 'utf8'));
    const script: string = pkg.scripts.placeholders;
    const seedStep = script.split('&&').find((s) => /scripts\/seed\.ts/.test(s));
    expect(seedStep, 'the placeholders script runs scripts/seed.ts').toBeDefined();
    const passed = /--updated-at[ =]['"]?([^\s'"]+)/.exec(seedStep!)?.[1];
    expect(passed, 'scripts/seed.ts gets --updated-at').toBeDefined();
    expect(Number.isNaN(Date.parse(passed!))).toBe(false);
    const committed = await updatedAts(join(booksDir, 'placeholder-store'));
    expect(committed.length).toBeGreaterThan(0);
    expect(new Set(committed)).toEqual(new Set([passed]));
  });
});
