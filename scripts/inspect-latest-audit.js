const { getDb } = require('../apps/api/dist/db/adapter.js');

async function main() {
  const db = await getDb();
  const id = 'aud_468b12ad50a5e7e7ee5c';

  const cols = await db.query('PRAGMA table_info(audit_agent_runs)');
  console.log('AGENT RUN COLS:', cols.map(c => c.name));

  const agentRuns = await db.query('SELECT * FROM audit_agent_runs WHERE audit_id = $1', [id]);
  agentRuns.forEach(r => {
    console.log(`\n- AGENT: ${r.agent_key} | STATUS: ${r.status}`);
    if (r.logs_json) {
      try {
        const logs = JSON.parse(r.logs_json);
        console.log('   logs count:', Array.isArray(logs) ? logs.length : 1);
        if (Array.isArray(logs)) {
          logs.slice(0, 5).forEach(l => console.log('   >', typeof l === 'string' ? l : JSON.stringify(l)));
        }
      } catch {}
    }
  });

  const artCols = await db.query('PRAGMA table_info(audit_artifacts)');
  console.log('\nARTIFACT COLS:', artCols.map(c => c.name));

  const artifacts = await db.query('SELECT * FROM audit_artifacts WHERE audit_id = $1', [id]);
  console.log('ARTIFACTS COUNT:', artifacts.length);
  artifacts.forEach(a => console.log(`- [${a.kind}] ${a.filename} (${a.byte_size} bytes)`));
}

main().catch(console.error);
