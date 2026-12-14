/**
 * Starts an isolated DineLy-only PostgreSQL instance on port 5433 for local migration/dev.
 * Data directory: apps/api/.dinely-postgres-data (gitignored, never touches Profytron).
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const apiRoot = join(__dirname, '..');
const dataDir = join(apiRoot, '.dinely-postgres-data');

const PORT = 5433;
const USER = 'dinely';
const PASSWORD = 'dinely_dev_password';
const DATABASE = 'dinely';

async function main() {
  mkdirSync(dataDir, { recursive: true });

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
  });

  // initdb refuses a populated directory, so only bootstrap a brand-new cluster.
  const isNewCluster = !existsSync(join(dataDir, 'PG_VERSION'));
  if (isNewCluster) await pg.initialise();
  await pg.start();
  if (isNewCluster) await pg.createDatabase(DATABASE);

  console.log(
    `DineLy PostgreSQL ready: postgresql://${USER}:${PASSWORD}@localhost:${PORT}/${DATABASE}`,
  );
  console.log('Press Ctrl+C to stop.');

  process.on('SIGINT', async () => {
    await pg.stop();
    process.exit(0);
  });
  process.on('SIGTERM', async () => {
    await pg.stop();
    process.exit(0);
  });

  await new Promise(() => undefined);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
