import { getConfig } from './config';
import { getDb, closeDb } from './db/adapter';
import { createApiApp } from './app';
import { startAutonomousWorkerLoop, stopAutonomousWorkerLoop } from './services/queue.service';

async function main() {
  const cfg = getConfig();
  await getDb();

  if (cfg.embeddedWorker) {
    await startAutonomousWorkerLoop();
  }

  const app = createApiApp();
  const server = app.listen(cfg.apiPort, () => {
    console.log(
      `[AI Universal Auditor API] Listening on http://localhost:${cfg.apiPort} (embeddedWorker=${cfg.embeddedWorker})`
    );
  });

  const shutdown = async () => {
    await stopAutonomousWorkerLoop();
    server.close();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[Fatal Boot Error]', err);
  process.exit(1);
});
