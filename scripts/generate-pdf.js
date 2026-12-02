const { getDb } = require('../apps/api/dist/db/adapter.js');
const { loadHydratedAudit, buildPdfReportBuffer } = require('../apps/api/dist/services/report-export.js');
const fs = require('fs');

async function main() {
  const db = await getDb();
  const id = 'aud_468b12ad50a5e7e7ee5c';
  const a = await db.queryOne('SELECT tenant_id FROM audits WHERE id = $1', [id]);
  console.log('Tenant:', a?.tenant_id);
  const result = await loadHydratedAudit(a.tenant_id, id, 'fr');
  if (!result) {
    console.log('Bundle not found');
    return;
  }
  const buf = await buildPdfReportBuffer(result.bundle, 'fr');
  fs.writeFileSync('test-audit-report.pdf', buf);
  console.log('Generated test-audit-report.pdf, size:', buf.length, 'bytes');
}

main().catch(console.error);
