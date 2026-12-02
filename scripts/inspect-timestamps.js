const { getDb } = require('../apps/api/dist/db/adapter.js');

async function main() {
  const db = await getDb();
  const id = 'aud_468b12ad50a5e7e7ee5c';
  const runs = await db.query('SELECT agent_key, started_at, completed_at FROM audit_agent_runs WHERE audit_id = $1 ORDER BY id', [id]);
  runs.forEach(r => console.log(`${r.agent_key} started: ${r.started_at} completed: ${r.completed_at}`));
}

main().catch(console.error);
