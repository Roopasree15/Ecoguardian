import 'dotenv/config';
import { connectDatabase } from './store.ts';
import { seedIfEmpty } from './seed.ts';

async function run() {
  const { mode } = await connectDatabase();
  console.log(`[Seed CLI] Connected in ${mode} mode.`);
  await seedIfEmpty();
  process.exit(0);
}

run().catch((err) => {
  console.error('[Seed CLI] Failed:', err);
  process.exit(1);
});
