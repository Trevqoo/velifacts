const fs = require('fs');
const path = require('path');

const pagePath = path.resolve(__dirname, '../apps/web/src/app/page.tsx');
let code = fs.readFileSync(pagePath, 'utf8');

// 1. Add state variable for agentCategoryFilter
if (!code.includes('agentCategoryFilter')) {
  code = code.replace(
    "const [pageRef = useRef",
    "const [agentCategoryFilter, setAgentCategoryFilter] = useState<'all' | 'recon' | 'security' | 'browser' | 'integrity'>('all');\n  const pageRef = useRef"
  );
  if (!code.includes('agentCategoryFilter')) {
    code = code.replace(
      "const pageRef = useRef<HTMLDivElement>(null);",
      "const pageRef = useRef<HTMLDivElement>(null);\n  const [agentCategoryFilter, setAgentCategoryFilter] = useState<'all' | 'recon' | 'security' | 'browser' | 'integrity'>('all');"
    );
  }
}

// 2. Add displayedAgents helper inside HomePage component
if (!code.includes('const displayedAgents =')) {
  code = code.replace(
    "const copy = EDITORIAL_COPY[locale] || EDITORIAL_COPY.en;",
    "const copy = EDITORIAL_COPY[locale] || EDITORIAL_COPY.en;\n  const displayedAgents = (copy.fleetAgents || []).filter(a => agentCategoryFilter === 'all' || a.category === agentCategoryFilter);"
  );
}

// 3. Insert the Fleet Section right before CHAPTER II Bento Grid
const fleetSectionJsx = `        {/* CHAPTER II — THE 13 AUTONOMOUS SPECIALIZED AGENTS FLEET */}
        <section
          id="agents-fleet"
          data-testid="autonomous-agents-fleet-section"
          className="border-t border-zinc-200/80 dark:border-white/[0.06] bg-gradient-to-b from-zinc-50/70 via-white to-zinc-50/50 dark:from-[#070b13] dark:via-[#090e18] dark:to-[#070b13] py-24 sm:py-32"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 aua-reveal">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 dark:bg-sky-400/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 text-[11px] font-mono uppercase tracking-[0.15em] mb-4">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-ping" />
                  {copy.fleetHeader?.eyebrow || 'PARALLEL MULTI-AGENT ARCHITECTURE'}
                </div>
                <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white leading-tight">
                  {copy.fleetHeader?.title || '13 Specialized Autonomous Agents. Zero Guesswork.'}
                </h2>
                <p className="mt-4 text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {copy.fleetHeader?.subtitle || 'Unlike generic black-box LLMs that hallucinate, VeliFacts dispatches a fleet of deterministic parallel workers. Each agent owns a dedicated diagnostic domain and executes in parallel in < 2 seconds.'}
                </p>
              </div>

              {/* Status Pill */}
              <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] shadow-sm">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
                <div className="text-xs">
                  <div className="font-semibold text-zinc-900 dark:text-white font-mono">13/13 PARALLEL WORKERS</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Zero-Hallucination Pipeline · F1=1.00</div>
                </div>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="mt-10 flex flex-wrap gap-2 pt-6 border-t border-zinc-200/80 dark:border-white/[0.06]">
              {[
                { id: 'all', label: copy.fleetHeader?.filterAll || 'All 13 agents', count: 13 },
                { id: 'recon', label: locale === 'fr' ? 'Reconnaissance & Réseau' : locale === 'de' ? 'Erkundung & Netzwerk' : 'Recon & Network', count: 3 },
                { id: 'security', label: locale === 'fr' ? 'Sécurité OWASP & AST' : locale === 'de' ? 'OWASP-Sicherheit & AST' : 'OWASP Security & AST', count: 3 },
                { id: 'browser', label: locale === 'fr' ? 'Navigateur Chromium & Mobile' : locale === 'de' ? 'Chromium-Browser & Mobil' : 'Chromium Browser & Mobile', count: 3 },
                { id: 'integrity', label: locale === 'fr' ? 'Zéro-Hallucination & Patchs' : locale === 'de' ? 'Zero-Halluzination & Patches' : 'Zero-Hallucination & Patches', count: 4 }
              ].map((tab) => {
                const active = agentCategoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAgentCategoryFilter(tab.id as any)}
                    className={\`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all \${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                        : 'bg-white dark:bg-white/[0.03] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-white/[0.06] hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                    }\`}
                  >
                    <span>{tab.label}</span>
                    <span className={\`px-1.5 py-0.5 rounded text-[10px] font-mono \${
                      active ? 'bg-white/20 dark:bg-black/20 text-white dark:text-zinc-950' : 'bg-zinc-100 dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400'
                    }\`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 13-Agent Interactive Grid */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedAgents.map((ag) => (
                <div
                  key={ag.num}
                  className="group relative rounded-2xl bg-white dark:bg-[#0b101d] border border-zinc-200/90 dark:border-white/[0.08] p-6 shadow-sm hover:shadow-md transition-all duration-200 hover:border-sky-500/40 dark:hover:border-sky-400/30 flex flex-col justify-between"
                >
                  <div>
                    {/* Top Agent Metadata Row */}
                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-100 dark:border-white/[0.06]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                          AGENT {ag.num}
                        </span>
                        <span className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 uppercase">
                          {ag.categoryLabel}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-white/[0.05] text-[10px] font-mono font-semibold text-zinc-600 dark:text-zinc-300">
                        {ag.latency}
                      </span>
                    </div>

                    {/* Agent Name & Smart Role */}
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-white tracking-[-0.01em] group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                      {ag.name}
                    </h3>
                    <div className="mt-1 text-xs font-medium text-sky-700 dark:text-sky-300">
                      {ag.role}
                    </div>

                    {/* What it does so cleverly */}
                    <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {ag.desc}
                    </p>
                  </div>

                  {/* Physical Evidence Chip Footer */}
                  <div className="mt-5 pt-3.5 border-t border-zinc-100 dark:border-white/[0.06] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 truncate max-w-[85%] font-mono">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">{ag.evidence}</span>
                    </div>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">✓</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Callout Banner */}
            <div className="mt-10 p-5 rounded-2xl bg-sky-500/[0.04] dark:bg-sky-400/[0.02] border border-sky-500/15 dark:border-sky-400/10 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 dark:bg-sky-400/10 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0 font-bold">
                  ⚡
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <strong className="text-zinc-900 dark:text-white">{locale === 'fr' ? 'Orchestration déterministe sans appel d\\'API LLM externe :' : locale === 'de' ? 'Deterministische Orchestrierung ohne externe LLM-API-Aufrufe:' : 'Deterministic orchestration without external LLM API dependencies:'}</strong> {locale === 'fr' ? 'Les 13 agents exécutent des sondes physiques en parallèle en RAM. Aucun risque d\\'hallucination, 0,00 € de coût de jetons, et résultat complet sous 2 secondes.' : locale === 'de' ? 'Die 13 Agenten führen physische Sonden parallel im RAM aus. Kein Halluzinationsrisiko, 0,00 € Token-Kosten und Gesamtergebnis in unter 2 Sekunden.' : 'All 13 agents execute physical probes in parallel in RAM. Zero hallucination risk, $0.00 token overhead, and full diagnostic completed in under 2 seconds.'}
                </p>
              </div>
              <Link
                href="/features"
                className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300"
              >
                <span>{locale === 'fr' ? 'Voir l’architecture technique' : locale === 'de' ? 'Technische Architektur ansehen' : 'Explore technical architecture'}</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        </section>

`;

if (!code.includes('id="agents-fleet"')) {
  code = code.replace(
    '{/* CHAPTER II — ASYMMETRIC ARCHITECTURAL BENTO GRID ("LESS IS MORE") */}',
    fleetSectionJsx + '        {/* CHAPTER III — ASYMMETRIC ARCHITECTURAL BENTO GRID ("LESS IS MORE") */}'
  );
  code = code.replace(
    '{/* CHAPTER III — 3-STEP ARCHITECTURAL FLOW */}',
    '{/* CHAPTER IV — 3-STEP ARCHITECTURAL FLOW */}'
  );
}

fs.writeFileSync(pagePath, code, 'utf8');
console.log('Successfully injected Fleet JSX into page.tsx.');
