// Usage: node scripts/seed.ts <originals-dir> <store> [--updated-at <iso>]   (<store>: a store folder, or `r2` for the buckets)
// Fills <store> from the Book folders in <originals-dir> (see `seed` in src/seed.ts). `--updated-at` stamps every Book
// with that time instead of the current one, so the same folders give the same documents (#7).
import { seed } from '../src/node.ts';

const [originalsDir, storeDir, flag, updatedAt] = process.argv.slice(2);
const usage = 'usage: seed.ts <originals-dir> <store-dir> [--updated-at <iso>]';
if (!originalsDir || !storeDir) throw new Error(usage);
if (flag !== undefined && (flag !== '--updated-at' || !updatedAt || Number.isNaN(Date.parse(updatedAt))))
  throw new Error(usage);
await seed(originalsDir, storeDir, { updatedAt });
