import { getConfig } from './config';
import { getDb, closeDb } from './db/adapter';
import { startAutonomousWorkerLoop, stopAutonomousWorkerLoop } from './services/queue.service';

async function runWorker() {
  const cfg = getConfig();
  await getDb();
  await startAutonomousWorkerLoop();
  console.log(
    `[AI Universal Auditor Worker] Active (workerId=${cfg.workerId}, concurrency=${cfg.workerConcurrency})`
  );

  const shutdown = async () => {
    await stopAutonomousWorkerLoop();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

runWorker().catch((err) => {
  console.error('[Fatal Worker Error]', err);
  process.exit(1);
});
