const { getDb } = require('../apps/api/dist/db/adapter.js');

async function main() {
  const db = await getDb();
  const auditId = 'aud_b116e5df41c8b58ffbe5';
  const audit = await db.queryOne('SELECT * FROM audits WHERE id = $1', [auditId]);
  console.log('AUDIT DETAILS:');
  console.log('ID:', audit.id);
  console.log('Status:', audit.status);
  console.log('Score Overall:', audit.score_overall);
  console.log('Created at:', audit.created_at);
  console.log('Target project_id:', audit.project_id);

  const project = await db.queryOne('SELECT * FROM projects WHERE id = $1', [audit.project_id]);
  console.log('PROJECT:', project ? { name: project.name, target_url: project.target_url } : 'none');

  const findings = await db.query(
    `SELECT f.id, f.canonical_code, f.module, f.agent_key, f.severity, f.affected_target, f.evidence_json, f.patch_diff,
            fl.title, fl.explanation, fl.recommendation
     FROM findings f
     LEFT JOIN finding_localizations fl ON fl.finding_id = f.id AND fl.locale = 'fr'
     WHERE f.audit_id = $1
     ORDER BY CASE f.severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END`,
    [auditId]
  );

  console.log('\nTOTAL FINDINGS:', findings.length);
  for (let i = 0; i < findings.length; i++) {
    const f = findings[i];
    console.log(`\n[${i + 1}] CODE: ${f.canonical_code} | SEV: ${f.severity} | AGENT: ${f.agent_key}`);
    console.log(`    Target: ${f.affected_target}`);
    console.log(`    Titre: ${f.title}`);
    console.log(`    Explication: ${f.explanation}`);
    console.log(`    Recommandation: ${f.recommendation}`);
    if (f.patch_diff) {
      console.log(`    Patch snippet: ${f.patch_diff.slice(0, 100).replace(/\n/g, ' ')}...`);
    }
  }

  // Also inspect credentials / test accounts
  const creds = await db.query('SELECT * FROM access_credentials');
  console.log('\nACCESS CREDENTIALS IN DB:', creds.length);
  for (const c of creds) {
    console.log(' - Credential ID:', c.id, 'Method:', c.access_method, 'Label:', c.label, 'Target:', c.target_url);
  }
}

main().catch(console.error);
