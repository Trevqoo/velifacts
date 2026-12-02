const fs = require('fs');
const path = require('path');

const pagePath = path.resolve(__dirname, '../apps/web/src/app/page.tsx');
let pageCode = fs.readFileSync(pagePath, 'utf8');

// Replace release tags
pageCode = pageCode.replace(
  "releaseTag: 'Version 6.0 · 0 % Hallucination · 100 % Preuves Matérielles · Audit Laser < 2s',",
  "releaseTag: 'Version 6.0 · 0 % Hallucination · 100 % Preuves Matérielles · Audit Approfondi Haute Vélocité',"
);
pageCode = pageCode.replace(
  "releaseTag: 'Release 6.0 · 0% Hallucinations · 100% Hard Evidence · <2s Laser Audit',",
  "releaseTag: 'Release 6.0 · 0% Hallucinations · 100% Hard Evidence · High-Velocity Deep Audit',"
);
pageCode = pageCode.replace(
  "releaseTag: 'Version 6.0 · 0 % Halluzination · 100 % Echte Beweise · < 2s Laser-Audit',",
  "releaseTag: 'Version 6.0 · 0 % Halluzination · 100 % Echte Beweise · High-Velocity Tiefen-Audit',"
);

// Replace footnotes
pageCode = pageCode.replace(
  "'Analyse chirurgicale en 2s · Zéro hallucination IA · Preuves vérifiées F1 = 1.00 · 0,00 € de jetons externes',",
  "'Audit approfondi en 15-30s · Zéro hallucination IA · Preuves vérifiées F1 = 1.00 · 0,00 € de jetons externes',"
);
pageCode = pageCode.replace(
  "'Surgical audit in 2s · Zero AI hallucinations · Verified evidence F1 = 1.00 · $0.00 external token cost',",
  "'Deep comprehensive audit in 15-30s · Zero AI hallucinations · Verified evidence F1 = 1.00 · $0.00 external token cost',"
);
pageCode = pageCode.replace(
  "'Chirurgisches Audit in 2s · Keine KI-Halluzinationen · Verifizierte Beweise F1 = 1.00 · 0,00 € externe Token-Kosten',",
  "'Tiefen-Audit in 15-30s · Keine KI-Halluzinationen · Verifizierte Beweise F1 = 1.00 · 0,00 € externe Token-Kosten',"
);

// Replace bento.autonomous.desc
pageCode = pageCode.replace(
  "Contrairement aux chatbots qui devinent ou hallucinent, nos 13 agents scannent le réseau réel, les en-têtes HTTP, le DOM et l’AST en moins de 2 secondes.",
  "Contrairement aux chatbots qui devinent ou hallucinent, nos 13 agents scannent le réseau réel, les en-têtes HTTP, le DOM et l’AST de manière approfondie en 15 à 30 secondes."
);
pageCode = pageCode.replace(
  "Unlike generic LLM chatbots that speculate or hallucinate issues, our 13 agents inspect live network traffic, HTTP headers, the DOM, and AST in under 2 seconds.",
  "Unlike generic LLM chatbots that speculate or hallucinate issues, our 13 agents thoroughly inspect live network traffic, HTTP headers, the DOM, and AST in 15 to 30 seconds."
);
pageCode = pageCode.replace(
  "Im Gegensatz zu generischen LLM-Chatbots, die mutmaßen oder halluzinieren, prüfen unsere 13 Agenten Live-Netzwerkverkehr, HTTP-Header, DOM und AST in unter 2 Sekunden.",
  "Im Gegensatz zu generischen LLM-Chatbots, die mutmaßen oder halluzinieren, prüfen unsere 13 Agenten Live-Netzwerkverkehr, HTTP-Header, DOM und AST gründlich in 15 bis 30 Sekunden."
);

// Replace matrix rows
pageCode = pageCode.replace(
  "aua: '< 2 secondes (multiplexage laser I/O en RAM)',",
  "aua: '15 à 30 secondes (pipeline asynchrone parallélisé)',"
);
pageCode = pageCode.replace(
  "aua: '< 2 seconds (laser I/O multiplexing in memory)',",
  "aua: '15 to 30 seconds (parallel asynchronous pipeline)',"
);
pageCode = pageCode.replace(
  "aua: '< 2 Sekunden (Laser-I/O-Multiplexing im RAM)',",
  "aua: '15 bis 30 Sekunden (parallele asynchrone Pipeline)',"
);

// Replace fleet subtitles
pageCode = pageCode.replace(
  "et s’exécute en parallèle en < 2s.",
  "et s’exécute en parallèle pour une couverture approfondie en 15 à 30s."
);
pageCode = pageCode.replace(
  "and executes in parallel in < 2 seconds.",
  "and executes in parallel for deep, rigorous coverage in 15 to 30s."
);
pageCode = pageCode.replace(
  "und arbeitet parallel in unter 2 Sekunden.",
  "und arbeitet parallel für gründliche, lückenlose Abdeckung in 15 bis 30s."
);

// Replace bottom callouts
pageCode = pageCode.replace(
  "et résultat complet sous 2 secondes.",
  "et audit approfondi complet en 15 à 30 secondes."
);
pageCode = pageCode.replace(
  "and full diagnostic completed in under 2 seconds.",
  "and full deep diagnostic completed in 15 to 30 seconds."
);
pageCode = pageCode.replace(
  "und Gesamtergebnis in unter 2 Sekunden.",
  "und gründliche Gesamtanalyse in 15 bis 30 Sekunden."
);

fs.writeFileSync(pagePath, pageCode, 'utf8');
console.log('page.tsx updated with credible timing metrics.');

// Also check features/page.tsx
const featuresPath = path.resolve(__dirname, '../apps/web/src/app/features/page.tsx');
if (fs.existsSync(featuresPath)) {
  let featCode = fs.readFileSync(featuresPath, 'utf8');
  featCode = featCode.replace(/< 2 secondes/g, '15 à 30 secondes');
  featCode = featCode.replace(/< 2 seconds/g, '15 to 30 seconds');
  featCode = featCode.replace(/< 2 Sekunden/g, '15 bis 30 Sekunden');
  featCode = featCode.replace(/en 2s/g, 'en 15-30s');
  fs.writeFileSync(featuresPath, featCode, 'utf8');
  console.log('features/page.tsx updated.');
}
