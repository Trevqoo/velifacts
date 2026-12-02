import dns from 'node:dns';
import tls from 'node:tls';
import yaml from 'js-yaml';
import { safeFetch } from '../security/ssrf-guard';
import type { AgentRunRecord, AuditRuntimeContext } from './types';

function cleanSemver(raw: string): string | null {
  const m = raw.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/);
  return m ? m[1] : null;
}

/**
 * AGENT 2: Security Agent (HTTP Posture, Cookies, Secrets & Live OSV.dev Dependency Scan)
 */
export async function runSecurityAgent(ctx: AuditRuntimeContext): Promise<AgentRunRecord> {
  const t0 = Date.now();
  if (!ctx.activeModules.has('security')) {
    return {
      agentKey: 'security',
      agentName: 'Security Agent',
      status: 'skipped',
      permissions: [],
      metrics: {},
      summary: 'Security module was not selected in audit scope.',
      durationMs: 0
    };
  }

  let osvCheckedCount = 0;
  let osvAdvisoriesFound = 0;
  const beforeSecFindings = ctx.candidates.length;

  ctx.emitLive({
    agentKey: 'security',
    level: 'action',
    targetUrl: ctx.discovery.finalUrl || ctx.targetUrl || undefined,
    message: {
      en: 'Security Agent: inspecting TLS/HTTPS posture, CSP, HSTS, Clickjacking, CORS, session cookies & secrets...',
      fr: 'Agent Sécurité : contrôle du chiffrement HTTPS, en-têtes CSP/HSTS/XFO, politique CORS, cookies de session et secrets...',
      de: 'Security-Agent: Prüfung von HTTPS/TLS, CSP, HSTS, Clickjacking-Schutz, CORS, Sitzungscookies und Geheimnissen...'
    }
  });

  // 1. Live HTTP Security Header & Cookie Posture
  if (ctx.targetUrl && ctx.discovery.finalUrl) {
    ctx.liveCounters.checksExecuted += 6;
    const h = ctx.discovery.responseHeaders;
    const url = ctx.discovery.finalUrl;

    if (!h['content-security-policy']) {
      ctx.candidates.push({
        canonicalCode: 'SEC_MISSING_CSP',
        module: 'security',
        agentKey: 'security',
        severity: 'medium',
        verificationStatus: 'confirmed',
        confidenceScore: 0.96,
        affectedTarget: url,
        evidence: { url, responseHeaders: h },
        reproductionSteps: [
          `Send GET request to ${url}.`,
          `Inspect HTTP response headers: Content-Security-Policy is absent.`
        ]
      });
    } else {
      const cspLower = h['content-security-policy'].toLowerCase();
      const hasUnsafe =
        (cspLower.includes("'unsafe-inline'") || cspLower.includes("'unsafe-eval'")) &&
        !cspLower.includes("'strict-dynamic'") &&
        !cspLower.includes("'nonce-");
      if (hasUnsafe) {
        ctx.candidates.push({
          canonicalCode: 'SEC_WEAK_CSP_POLICY',
          module: 'security',
          agentKey: 'security',
          severity: 'medium',
          verificationStatus: 'confirmed',
          confidenceScore: 0.94,
          affectedTarget: url,
          contextNote: h['content-security-policy'].slice(0, 90),
          evidence: {
            url,
            responseHeaders: { 'content-security-policy': h['content-security-policy'] },
            snippet: h['content-security-policy']
          },
          reproductionSteps: [
            `Send GET request to ${url}.`,
            `Inspect Content-Security-Policy header: permits 'unsafe-inline' or 'unsafe-eval' without cryptographic nonces.`
          ]
        });
      }
    }

    if (url.startsWith('https://') && !h['strict-transport-security']) {
      ctx.candidates.push({
        canonicalCode: 'SEC_MISSING_HSTS',
        module: 'security',
        agentKey: 'security',
        severity: 'medium',
        verificationStatus: 'confirmed',
        confidenceScore: 0.97,
        affectedTarget: url,
        evidence: { url, responseHeaders: h },
        reproductionSteps: [
          `Send HTTPS GET request to ${url}.`,
          `Verify Strict-Transport-Security header is missing.`
        ]
      });
    }

    const csp = h['content-security-policy'] || '';
    if (!h['x-frame-options'] && !csp.includes('frame-ancestors')) {
      ctx.candidates.push({
        canonicalCode: 'SEC_MISSING_XFO',
        module: 'security',
        agentKey: 'security',
        severity: 'low',
        verificationStatus: 'confirmed',
        confidenceScore: 0.95,
        affectedTarget: url,
        evidence: { url, responseHeaders: h },
        reproductionSteps: [
          `Inspect response headers on ${url}.`,
          `Neither X-Frame-Options nor CSP frame-ancestors is present.`
        ]
      });
    }

    if ((h['x-content-type-options'] || '').toLowerCase() !== 'nosniff') {
      ctx.candidates.push({
        canonicalCode: 'SEC_MISSING_XCTO',
        module: 'security',
        agentKey: 'security',
        severity: 'low',
        verificationStatus: 'confirmed',
        confidenceScore: 0.96,
        affectedTarget: url,
        evidence: { url, responseHeaders: h },
        reproductionSteps: [
          `Inspect response headers on ${url}.`,
          `X-Content-Type-Options: nosniff is missing.`
        ]
      });
    }

    if (h['access-control-allow-origin'] === '*') {
      ctx.candidates.push({
        canonicalCode: 'SEC_CORS_WILDCARD',
        module: 'security',
        agentKey: 'security',
        severity: 'medium',
        verificationStatus: 'confirmed',
        confidenceScore: 0.93,
        affectedTarget: url,
        evidence: {
          url,
          responseHeaders: { 'access-control-allow-origin': h['access-control-allow-origin'] }
        },
        reproductionSteps: [
          `Send HTTP request to ${url}.`,
          `Observe Access-Control-Allow-Origin: * header.`
        ]
      });
    }

    for (const cookie of ctx.discovery.setCookies) {
      const lower = cookie.toLowerCase();
      const cookieName = cookie.split('=')[0]?.trim() || 'cookie';
      const missingFlags: string[] = [];
      if (!lower.includes('httponly')) missingFlags.push('HttpOnly');
      if (url.startsWith('https://') && !lower.includes('secure')) missingFlags.push('Secure');
      if (!lower.includes('samesite')) missingFlags.push('SameSite');

      if (missingFlags.length > 0) {
        ctx.candidates.push({
          canonicalCode: 'SEC_INSECURE_COOKIE',
          module: 'security',
          agentKey: 'security',
          severity: missingFlags.includes('HttpOnly') ? 'medium' : 'low',
          verificationStatus: 'confirmed',
          confidenceScore: 0.94,
          affectedTarget: `${url} [Cookie: ${cookieName}]`,
          contextNote: `Missing ${missingFlags.join(', ')}`,
          evidence: {
            url,
            snippet: `${cookieName}=<redacted>; missing: ${missingFlags.join(', ')}`
          },
          reproductionSteps: [
            `Request ${url} and inspect Set-Cookie header for "${cookieName}".`,
            `Missing attributes: ${missingFlags.join(', ')}.`
          ]
        });
      }
    }

    // 1b. DNS Anti-Spoofing (SPF & DMARC) and TLS/SSL Handshake & Expiration Inspection
    try {
      const targetHost = new URL(url).hostname;
      const isPublicDomain = Boolean(targetHost) && !/^(?:localhost|127\.|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.|::1)$/i.test(targetHost);

      if (isPublicDomain) {
        ctx.liveCounters.checksExecuted += 3;

        // A. SPF TXT Query
        try {
          const txtRecords = await dns.promises.resolveTxt(targetHost);
          const spfRecord = txtRecords.flat().find((r) => r.toLowerCase().startsWith('v=spf1'));
          if (!spfRecord) {
            ctx.candidates.push({
              canonicalCode: 'SEC_MISSING_SPF',
              module: 'security',
              agentKey: 'security',
              severity: 'high',
              verificationStatus: 'confirmed',
              confidenceScore: 0.98,
              affectedTarget: `DNS TXT (${targetHost})`,
              evidence: {
                url,
                rawLog: `DNS TXT lookup on ${targetHost} returned ${txtRecords.length} record(s), zero v=spf1 policy.`
              },
              reproductionSteps: [
                `Query DNS TXT records for ${targetHost}: nslookup -type=TXT ${targetHost}`,
                `Observe absence of v=spf1 record.`
              ]
            });
          }
        } catch (dnsErr: any) {
          if (dnsErr?.code === 'ENODATA' || dnsErr?.code === 'ENOTFOUND') {
            ctx.candidates.push({
              canonicalCode: 'SEC_MISSING_SPF',
              module: 'security',
              agentKey: 'security',
              severity: 'high',
              verificationStatus: 'confirmed',
              confidenceScore: 0.98,
              affectedTarget: `DNS TXT (${targetHost})`,
              evidence: {
                url,
                rawLog: `DNS TXT query for ${targetHost} returned ${dnsErr.code} (no SPF record published).`
              },
              reproductionSteps: [
                `Query DNS TXT records for ${targetHost}: nslookup -type=TXT ${targetHost}`,
                `DNS server returned ${dnsErr.code}: no SPF record published.`
              ]
            });
          }
        }

        // B. DMARC TXT Query (_dmarc.<targetHost>)
        const dmarcHost = `_dmarc.${targetHost}`;
        try {
          const dmarcRecords = await dns.promises.resolveTxt(dmarcHost);
          const dmarcRecord = dmarcRecords.flat().find((r) => r.toLowerCase().startsWith('v=dmarc1'));
          if (!dmarcRecord) {
            ctx.candidates.push({
              canonicalCode: 'SEC_MISSING_DMARC',
              module: 'security',
              agentKey: 'security',
              severity: 'high',
              verificationStatus: 'confirmed',
              confidenceScore: 0.98,
              affectedTarget: `DNS TXT (${dmarcHost})`,
              evidence: {
                url,
                rawLog: `DNS lookup on ${dmarcHost} returned records without v=DMARC1 policy.`
              },
              reproductionSteps: [
                `Query DNS TXT records for ${dmarcHost}: nslookup -type=TXT ${dmarcHost}`,
                `Observe absence of v=DMARC1 policy.`
              ]
            });
          }
        } catch (dmarcErr: any) {
          if (dmarcErr?.code === 'ENODATA' || dmarcErr?.code === 'ENOTFOUND') {
            ctx.candidates.push({
              canonicalCode: 'SEC_MISSING_DMARC',
              module: 'security',
              agentKey: 'security',
              severity: 'high',
              verificationStatus: 'confirmed',
              confidenceScore: 0.98,
              affectedTarget: `DNS TXT (${dmarcHost})`,
              evidence: {
                url,
                rawLog: `DNS query for ${dmarcHost} returned ${dmarcErr.code} (no DMARC policy).`
              },
              reproductionSteps: [
                `Query DNS TXT records for ${dmarcHost}: nslookup -type=TXT ${dmarcHost}`,
                `DNS server returned ${dmarcErr.code}: no DMARC record published.`
              ]
            });
          }
        }

        // C. TLS / SSL Certificate Health & Remaining Lifetime
        if (url.startsWith('https://')) {
          await new Promise<void>((resolve) => {
            try {
              const socket = tls.connect(
                {
                  host: targetHost,
                  port: 443,
                  servername: targetHost,
                  timeout: 5000,
                  rejectUnauthorized: false
                },
                () => {
                  try {
                    const cert = socket.getPeerCertificate();
                    const protocol = socket.getProtocol();
                    const validTo = cert?.valid_to ? new Date(cert.valid_to) : null;
                    const remainingDays = validTo ? Math.round((validTo.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;

                    if (validTo && remainingDays !== null) {
                      if (remainingDays <= 0) {
                        ctx.candidates.push({
                          canonicalCode: 'SEC_SSL_INVALID',
                          module: 'security',
                          agentKey: 'security',
                          severity: 'critical',
                          verificationStatus: 'confirmed',
                          confidenceScore: 0.99,
                          affectedTarget: `TLS (${targetHost}:443)`,
                          contextNote: `Expired ${Math.abs(remainingDays)} day(s) ago`,
                          evidence: {
                            url,
                            rawLog: `Certificate expired on ${cert.valid_to}. Protocol: ${protocol}, Issuer: ${cert.issuer?.O || 'Unknown'}`
                          },
                          reproductionSteps: [
                            `Establish TLS handshake with ${targetHost}:443.`,
                            `Inspect certificate validity: expired on ${cert.valid_to}.`
                          ]
                        });
                      } else if (remainingDays <= 25) {
                        ctx.candidates.push({
                          canonicalCode: 'SEC_SSL_EXPIRING_SOON',
                          module: 'security',
                          agentKey: 'security',
                          severity: 'medium',
                          verificationStatus: 'confirmed',
                          confidenceScore: 0.98,
                          affectedTarget: `TLS (${targetHost}:443)`,
                          contextNote: `${remainingDays} day(s) remaining until expiration`,
                          evidence: {
                            url,
                            rawLog: `Certificate expires on ${cert.valid_to} (${remainingDays} days remaining). Issuer: ${cert.issuer?.O || 'Unknown'}`
                          },
                          reproductionSteps: [
                            `Inspect TLS certificate on ${targetHost}:443.`,
                            `Observe expiration date ${cert.valid_to} (< 25 days remaining).`
                          ]
                        });
                      }
                    }

                    if (protocol && (protocol === 'TLSv1' || protocol === 'TLSv1.1')) {
                      ctx.candidates.push({
                        canonicalCode: 'SEC_SSL_INVALID',
                        module: 'security',
                        agentKey: 'security',
                        severity: 'high',
                        verificationStatus: 'confirmed',
                        confidenceScore: 0.98,
                        affectedTarget: `TLS (${targetHost}:443)`,
                        contextNote: `Obsolete protocol ${protocol} negotiated`,
                        evidence: {
                          url,
                          rawLog: `Server negotiated deprecated ${protocol}. Modern standards require TLSv1.2 or TLSv1.3.`
                        },
                        reproductionSteps: [
                          `Initiate TLS connection to ${targetHost}:443.`,
                          `Observe deprecated protocol negotiated: ${protocol}.`
                        ]
                      });
                    }
                  } finally {
                    socket.destroy();
                    resolve();
                  }
                }
              );
              socket.on('error', () => {
                socket.destroy();
                resolve();
              });
              socket.on('timeout', () => {
                socket.destroy();
                resolve();
              });
            } catch {
              resolve();
            }
          });
        }
      }
    } catch {}
  }

  // 2. Secret Pattern Detection on HTML & Source Files
  const secretPatterns: Array<{ name: string; regex: RegExp }> = [
    { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
    { name: 'Private Key Block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
    { name: 'Stripe Live Secret Key', regex: /\bsk_live_[0-9a-zA-Z]{20,}\b/ },
    { name: 'Hardcoded Secret Assignment', regex: /(?:api_key|apikey|jwt_secret|client_secret)\s*[:=]\s*["'][A-Za-z0-9_-]{20,}["']/i }
  ];

  if (ctx.discovery.htmlBody && ctx.discovery.finalUrl) {
    for (const sp of secretPatterns) {
      const m = sp.regex.exec(ctx.discovery.htmlBody);
      if (m) {
        ctx.candidates.push({
          canonicalCode: 'SEC_EXPOSED_SECRET',
          module: 'security',
          agentKey: 'security',
          severity: 'critical',
          verificationStatus: 'confirmed',
          confidenceScore: 0.95,
          affectedTarget: ctx.discovery.finalUrl,
          contextNote: sp.name,
          evidence: {
            url: ctx.discovery.finalUrl,
            snippet: `${m[0].slice(0, 10)}...[REDACTED]`
          },
          reproductionSteps: [
            `View page source on ${ctx.discovery.finalUrl}.`,
            `Locate exposed ${sp.name} pattern.`
          ]
        });
      }
    }

    // 2b. Sensitive Server Dot-File & Repository Exposure Probe (/.env, /.git/HEAD)
    try {
      const origin = new URL(ctx.discovery.finalUrl).origin;
      ctx.discovery.sensitivePathsProbed = 2;
      ctx.liveCounters.checksExecuted += 2;
      const [envProbe, gitProbe] = await Promise.all([
        safeFetch(`${origin}/.env`, { method: 'GET' }).catch(() => null),
        safeFetch(`${origin}/.git/HEAD`, { method: 'GET' }).catch(() => null)
      ]);

      if (envProbe && envProbe.response.status === 200) {
        const envText = (await envProbe.response.text().catch(() => '')).slice(0, 1500);
        const isHtml = /<!doctype\s+html|<html\b|<body\b/i.test(envText);
        if (
          !isHtml &&
          /^(?:DATABASE_URL|JWT_SECRET|STRIPE_SECRET_KEY|AWS_SECRET_ACCESS_KEY|API_KEY|SECRET_KEY|PRIVATE_KEY|DB_PASSWORD)\s*=\s*\S+/m.test(
            envText
          )
        ) {
          ctx.candidates.push({
            canonicalCode: 'SEC_SENSITIVE_FILE_EXPOSURE',
            module: 'security',
            agentKey: 'security',
            severity: 'critical',
            verificationStatus: 'confirmed',
            confidenceScore: 0.99,
            affectedTarget: `${origin}/.env`,
            contextNote: 'Exposed /.env configuration file',
            evidence: {
              url: `${origin}/.env`,
              httpStatus: 200,
              snippet: envText
                .split(/\r?\n/)[0]
                ?.replace(/=.+$/, '=[REDACTED_ENV_SECRET]')
            },
            reproductionSteps: [
              `Send GET request to ${origin}/.env.`,
              `Observe HTTP 200 response containing plaintext KEY=VALUE environment secrets.`
            ]
          });
        }
      }

      if (gitProbe && gitProbe.response.status === 200) {
        const gitText = (await gitProbe.response.text().catch(() => '')).slice(0, 500);
        const isHtml = /<!doctype\s+html|<html\b/i.test(gitText);
        if (!isHtml && /^ref:\s+refs\/heads\/\S+/m.test(gitText)) {
          ctx.candidates.push({
            canonicalCode: 'SEC_SENSITIVE_FILE_EXPOSURE',
            module: 'security',
            agentKey: 'security',
            severity: 'critical',
            verificationStatus: 'confirmed',
            confidenceScore: 0.99,
            affectedTarget: `${origin}/.git/HEAD`,
            contextNote: 'Exposed /.git/HEAD repository metadata',
            evidence: {
              url: `${origin}/.git/HEAD`,
              httpStatus: 200,
              snippet: gitText.trim().slice(0, 120)
            },
            reproductionSteps: [
              `Send GET request to ${origin}/.git/HEAD.`,
              `Observe HTTP 200 response exposing Git branch ref "${gitText.trim()}".`
            ]
          });
        }
      }

      // 2c. Client JS Bundle & SourceMap Inspector (<script src="...">)
      const scriptSrcRegex = /<script\b[^>]*\bsrc=["']([^"']+\.js(?:\?[^"']*)?)["']/gi;
      const scriptUrls: string[] = [];
      let sMatch: RegExpExecArray | null;
      while ((sMatch = scriptSrcRegex.exec(ctx.discovery.htmlBody)) !== null && scriptUrls.length < 4) {
        try {
          const resolvedScript = new URL(sMatch[1], ctx.discovery.finalUrl);
          if (resolvedScript.origin === origin && !scriptUrls.includes(resolvedScript.toString())) {
            scriptUrls.push(resolvedScript.toString());
          }
        } catch {}
      }

      ctx.discovery.jsBundlesInspected = scriptUrls.length;
      for (const sUrl of scriptUrls) {
        try {
          const bundleRes = await safeFetch(sUrl, { method: 'GET' });
          if (bundleRes.response.status === 200) {
            const jsBody = (await bundleRes.response.text().catch(() => '')).slice(0, 250_000);
            ctx.liveCounters.checksExecuted++;

            for (const sp of secretPatterns) {
              const bm = sp.regex.exec(jsBody);
              if (bm) {
                ctx.candidates.push({
                  canonicalCode: 'SEC_BUNDLE_SECRET_OR_SOURCEMAP',
                  module: 'security',
                  agentKey: 'security',
                  severity: 'high',
                  verificationStatus: 'confirmed',
                  confidenceScore: 0.96,
                  affectedTarget: sUrl,
                  contextNote: `${sp.name} in client JS bundle`,
                  evidence: {
                    url: sUrl,
                    snippet: `${bm[0].slice(0, 12)}...[REDACTED_BUNDLE_SECRET]`
                  },
                  reproductionSteps: [
                    `Download client JavaScript bundle ${sUrl}.`,
                    `Locate hardcoded ${sp.name} compiled into client bundle.`
                  ]
                });
                break;
              }
            }

            // Harvest hidden /api/... routes from client JS bundle for API Agent
            const apiRouteRe = /["'](\/api\/[a-zA-Z0-9/_-]+)["']/g;
            let aMatch: RegExpExecArray | null;
            while ((aMatch = apiRouteRe.exec(jsBody)) !== null) {
              try {
                const fullApi = new URL(aMatch[1], origin).toString();
                if (!ctx.discovery.discoveredLinks.includes(fullApi) && ctx.discovery.discoveredLinks.length < 45) {
                  ctx.discovery.discoveredLinks.push(fullApi);
                }
              } catch {}
            }

            // Check if production SourceMap (.js.map) is publicly downloadable
            const mapUrl = `${sUrl.split('?')[0]}.map`;
            const mapRes = await safeFetch(mapUrl, { method: 'GET' }).catch(() => null);
            if (mapRes && mapRes.response.status === 200) {
              const mapText = (await mapRes.response.text().catch(() => '')).slice(0, 2000);
              if (
                !mapText.includes('<html') &&
                mapText.includes('"version"') &&
                mapText.includes('"sources"') &&
                mapText.includes('"mappings"')
              ) {
                ctx.candidates.push({
                  canonicalCode: 'SEC_BUNDLE_SECRET_OR_SOURCEMAP',
                  module: 'security',
                  agentKey: 'security',
                  severity: 'medium',
                  verificationStatus: 'confirmed',
                  confidenceScore: 0.97,
                  affectedTarget: mapUrl,
                  contextNote: 'Publicly accessible .js.map SourceMap',
                  evidence: {
                    url: mapUrl,
                    httpStatus: 200,
                    snippet: mapText.slice(0, 160)
                  },
                  reproductionSteps: [
                    `Send GET request to ${mapUrl}.`,
                    `Observe HTTP 200 response returning original unminified source map JSON.`
                  ]
                });
              }
            }
          }
        } catch {}
      }
    } catch {}
  }

  for (const file of ctx.discovery.sourceFiles) {
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const sp of secretPatterns) {
        if (sp.regex.test(line)) {
          ctx.candidates.push({
            canonicalCode: 'SEC_EXPOSED_SECRET',
            module: 'security',
            agentKey: 'security',
            severity: 'critical',
            verificationStatus: 'suspected',
            confidenceScore: 0.86,
            affectedTarget: `${file.relativePath}:${idx + 1}`,
            filePath: file.relativePath,
            lineNumber: idx + 1,
            contextNote: sp.name,
            evidence: {
              snippet: line.replace(/([:=]\s*["'])[A-Za-z0-9_-]{8,}(["'])/g, '$1[REDACTED_SECRET]$2')
            },
            reproductionSteps: [
              `Open ${file.relativePath} at line ${idx + 1}.`,
              `Inspect hardcoded ${sp.name} literal.`
            ]
          });
        }
      }
    });
  }

  // 3. Live OSV.dev Open-Source Vulnerability Check on package.json / requirements.txt
  const queries: Array<{ ecosystem: string; name: string; version: string; file: string }> = [];
  for (const file of ctx.discovery.sourceFiles) {
    if (file.relativePath.endsWith('package.json')) {
      try {
        const pkg = JSON.parse(file.content);
        const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
        for (const [depName, verSpec] of Object.entries(allDeps)) {
          const cleanVer = cleanSemver(String(verSpec));
          if (cleanVer && queries.length < 40) {
            queries.push({ ecosystem: 'npm', name: depName, version: cleanVer, file: file.relativePath });
          }
        }
      } catch {}
    } else if (file.relativePath.endsWith('requirements.txt')) {
      for (const rawLine of file.content.split(/\r?\n/)) {
        const m = rawLine.trim().match(/^([A-Za-z0-9_.-]+)==([0-9A-Za-z_.-]+)/);
        if (m && queries.length < 40) {
          queries.push({ ecosystem: 'PyPI', name: m[1], version: m[2], file: file.relativePath });
        }
      }
    }
  }

  if (queries.length > 0) {
    osvCheckedCount = queries.length;
    try {
      const osvRes = await fetch('https://api.osv.dev/v1/querybatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queries: queries.map((q) => ({
            package: { name: q.name, ecosystem: q.ecosystem },
            version: q.version
          }))
        })
      });
      if (osvRes.ok) {
        const osvJson = (await osvRes.json()) as { results?: Array<{ vulns?: Array<{ id: string; modified?: string }> }> };
        (osvJson.results || []).forEach((resItem, index) => {
          const q = queries[index];
          const vulns = resItem.vulns || [];
          if (vulns.length > 0 && q) {
            osvAdvisoriesFound += vulns.length;
            const topVuln = vulns[0];
            ctx.candidates.push({
              canonicalCode: 'SEC_OSV_VULNERABILITY',
              module: 'security',
              agentKey: 'security',
              severity: 'high',
              verificationStatus: 'confirmed',
              confidenceScore: 0.98,
              affectedTarget: `${q.name}@${q.version} (${q.file})`,
              filePath: q.file,
              lineNumber: 1,
              contextNote: `${q.name}@${q.version} -> ${topVuln.id}`,
              evidence: {
                osvAdvisoryId: topVuln.id,
                packageName: q.name,
                installedVersion: q.version,
                rawLog: `Total OSV advisories matching ${q.name}@${q.version}: ${vulns.map((v) => v.id).slice(0, 5).join(', ')}`
              },
              reproductionSteps: [
                `Inspect ${q.file} dependency "${q.name}": "${q.version}".`,
                `Query https://osv.dev/vulnerability/${topVuln.id} for advisory details.`
              ]
            });
          }
        });
      } else {
        ctx.untestedAreas.push(`OSV.dev live dependency API returned HTTP ${osvRes.status}; online CVE check incomplete.`);
      }
    } catch {
      ctx.untestedAreas.push('OSV.dev live dependency service was unreachable from worker network.');
    }
  }

  ctx.liveCounters.checksExecuted += osvCheckedCount > 0 ? 2 : 1;
  ctx.liveCounters.findingsDetected = ctx.candidates.length;
  const secNewFindings = ctx.candidates.length - beforeSecFindings;
  ctx.emitLive({
    agentKey: 'security',
    level: secNewFindings > 0 ? 'warning' : 'success',
    message: {
      en: `Security Agent completed: ${Object.keys(ctx.discovery.responseHeaders).length} HTTP headers, ${ctx.discovery.setCookies.length} cookies, and ${osvCheckedCount} OSV packages checked (${secNewFindings} issue(s) flagged).`,
      fr: `Agent Sécurité terminé : ${Object.keys(ctx.discovery.responseHeaders).length} en-têtes HTTP, ${ctx.discovery.setCookies.length} cookies et ${osvCheckedCount} dépendances OSV vérifiés (${secNewFindings} point(s) relevé(s)).`,
      de: `Security-Agent abgeschlossen: ${Object.keys(ctx.discovery.responseHeaders).length} HTTP-Header, ${ctx.discovery.setCookies.length} Cookies und ${osvCheckedCount} OSV-Pakete geprüft (${secNewFindings} Befund(e)).`
    }
  });

  return {
    agentKey: 'security',
    agentName: 'Security Agent',
    status: 'completed',
    permissions: ['network:headers', 'source:secrets', 'external:osv_api'],
    metrics: {
      headersEvaluated: Object.keys(ctx.discovery.responseHeaders).length,
      cookiesEvaluated: ctx.discovery.setCookies.length,
      osvPackagesChecked: osvCheckedCount,
      osvAdvisoriesFound
    },
    summary: `Audited HTTP security headers, ${ctx.discovery.setCookies.length} cookies, secret patterns, and ${osvCheckedCount} dependencies against OSV.dev (${osvAdvisoriesFound} advisories).`,
    durationMs: Date.now() - t0
  };
}

/**
 * AGENT 3: Code Analysis Agent
 */
export async function runCodeAnalysisAgent(ctx: AuditRuntimeContext): Promise<AgentRunRecord> {
  const t0 = Date.now();
  if (!ctx.activeModules.has('code_architecture')) {
    return {
      agentKey: 'code_analysis',
      agentName: 'Code Analysis Agent',
      status: 'skipped',
      permissions: [],
      metrics: {},
      summary: 'Code & Architecture module not selected.',
      durationMs: 0
    };
  }

  if (ctx.discovery.sourceFiles.length === 0) {
    const msg =
      'Source-level code & architecture analysis skipped: no repository or ZIP archive is connected (URL-only projects cannot inspect private backend source code).';
    ctx.untestedAreas.push(msg);
    ctx.emitLive({
      agentKey: 'code_analysis',
      level: 'info',
      message: {
        en: 'Code Analysis Agent: URL-only scope detected (no GitHub/ZIP source connected) — recording transparent scope boundary.',
        fr: 'Agent Code & Architecture : cible URL seule (sans dépôt GitHub/ZIP joint) — limite de périmètre documentée avec transparence.',
        de: 'Code-Analyse-Agent: Nur-URL-Projekt (kein GitHub/ZIP verbunden) — transparente Umfangsgrenze protokolliert.'
      }
    });
    return {
      agentKey: 'code_analysis',
      agentName: 'Code Analysis Agent',
      status: 'skipped',
      permissions: ['source:read_ast'],
      metrics: { filesAnalyzed: 0 },
      summary: msg,
      durationMs: Date.now() - t0
    };
  }

  ctx.emitLive({
    agentKey: 'code_analysis',
    level: 'action',
    message: {
      en: `Code Analysis Agent: scanning ${ctx.discovery.sourceFiles.length} source files for dangerous execution sinks & SQL concatenation...`,
      fr: `Agent Code & Architecture : inspection statique de ${ctx.discovery.sourceFiles.length} fichiers sources (injections SQL, eval, innerHTML)...`,
      de: `Code-Analyse-Agent: Statische Prüfung von ${ctx.discovery.sourceFiles.length} Quelldateien auf unsichere Ausführung & SQL-Verkettung...`
    }
  });

  let issuesCount = 0;
  for (const file of ctx.discovery.sourceFiles) {
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/\beval\s*\(|\bnew\s+Function\s*\(|dangerouslySetInnerHTML|\.innerHTML\s*=\s*[^"'`\s]/.test(line)) {
        issuesCount++;
        ctx.candidates.push({
          canonicalCode: 'CODE_DANGEROUS_EXECUTION',
          module: 'code_architecture',
          agentKey: 'code_analysis',
          severity: /\beval\s*\(|\bnew\s+Function\s*\(/.test(line) ? 'high' : 'medium',
          verificationStatus: 'suspected',
          confidenceScore: 0.78,
          affectedTarget: `${file.relativePath}:${idx + 1}`,
          filePath: file.relativePath,
          lineNumber: idx + 1,
          evidence: { snippet: line.trim().slice(0, 220) },
          reproductionSteps: [
            `Open ${file.relativePath} at line ${idx + 1}.`,
            `Verify whether untrusted input reaches dynamic execution / HTML sink.`
          ]
        });
      }

      if (/(?:SELECT|INSERT|UPDATE|DELETE)\s+.+(?:\+\s*[a-zA-Z_$]|\$\{)/i.test(line)) {
        issuesCount++;
        ctx.candidates.push({
          canonicalCode: 'CODE_SQL_CONCAT',
          module: 'code_architecture',
          agentKey: 'code_analysis',
          severity: 'high',
          verificationStatus: 'suspected',
          confidenceScore: 0.82,
          affectedTarget: `${file.relativePath}:${idx + 1}`,
          filePath: file.relativePath,
          lineNumber: idx + 1,
          evidence: { snippet: line.trim().slice(0, 220) },
          reproductionSteps: [
            `Inspect SQL construction in ${file.relativePath}:${idx + 1}.`,
            `Replace direct string interpolation with bound query parameters.`
          ]
        });
      }

      if (
        /createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)/i.test(line) ||
        /\bjwt\.decode\s*\(/i.test(line) ||
        /(?:token|secret|otp|password|resetCode|sessionId)\w*\s*=.*Math\.random\s*\(\)/i.test(line)
      ) {
        issuesCount++;
        ctx.candidates.push({
          canonicalCode: 'CODE_WEAK_CRYPTO_OR_AUTH',
          module: 'code_architecture',
          agentKey: 'code_analysis',
          severity: 'high',
          verificationStatus: 'suspected',
          confidenceScore: 0.86,
          affectedTarget: `${file.relativePath}:${idx + 1}`,
          filePath: file.relativePath,
          lineNumber: idx + 1,
          evidence: { snippet: line.trim().slice(0, 220) },
          reproductionSteps: [
            `Open ${file.relativePath} at line ${idx + 1}.`,
            `Replace weak hash/random/unverified JWT decode with CSPRNG or verified signature primitives.`
          ]
        });
      }
    });

    // Multi-line SQL template-literal interpolation check
    const multiLineSqlRe = /`[^`]*?\b(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[\s\S]{1,220}?\$\{[^}]+\}[^`]*?`/gi;
    let mSql: RegExpExecArray | null;
    while ((mSql = multiLineSqlRe.exec(file.content)) !== null) {
      if (!mSql[0].includes('\n')) continue; // Single-line already caught above
      const lineNum = file.content.slice(0, mSql.index).split(/\r?\n/).length;
      issuesCount++;
      ctx.candidates.push({
        canonicalCode: 'CODE_SQL_CONCAT',
        module: 'code_architecture',
        agentKey: 'code_analysis',
        severity: 'high',
        verificationStatus: 'suspected',
        confidenceScore: 0.85,
        affectedTarget: `${file.relativePath}:${lineNum}`,
        filePath: file.relativePath,
        lineNumber: lineNum,
        contextNote: 'Multi-line SQL template literal interpolation',
        evidence: { snippet: mSql[0].replace(/\s+/g, ' ').trim().slice(0, 220) },
        reproductionSteps: [
          `Inspect multi-line SQL template literal starting at ${file.relativePath}:${lineNum}.`,
          `Replace \${...} interpolation with parameterized placeholders ($1, ?).`
        ]
      });
    }

    // Silent empty catch block check (catch (e) {})
    const silentCatchRe = /\bcatch\s*\([^)]+\)\s*\{\s*\}/g;
    const cMatch = silentCatchRe.exec(file.content);
    if (cMatch) {
      const lineNum = file.content.slice(0, cMatch.index).split(/\r?\n/).length;
      issuesCount++;
      ctx.candidates.push({
        canonicalCode: 'CODE_SILENT_ERROR_SWALLOW',
        module: 'code_architecture',
        agentKey: 'code_analysis',
        severity: 'low',
        verificationStatus: 'suspected',
        confidenceScore: 0.81,
        affectedTarget: `${file.relativePath}:${lineNum}`,
        filePath: file.relativePath,
        lineNumber: lineNum,
        evidence: { snippet: cMatch[0] },
        reproductionSteps: [
          `Inspect empty catch block at ${file.relativePath}:${lineNum}.`,
          `Log or propagate the caught exception instead of discarding it silently.`
        ]
      });
    }
  }

  ctx.liveCounters.checksExecuted += 4;
  ctx.liveCounters.findingsDetected = ctx.candidates.length;
  ctx.emitLive({
    agentKey: 'code_analysis',
    level: issuesCount > 0 ? 'warning' : 'success',
    message: {
      en: `Code Analysis Agent completed: ${ctx.discovery.sourceFiles.length} source files inspected (${issuesCount} risk pattern(s) flagged).`,
      fr: `Agent Code & Architecture terminé : ${ctx.discovery.sourceFiles.length} fichiers inspectés (${issuesCount} motif(s) à risque détecté(s)).`,
      de: `Code-Analyse-Agent abgeschlossen: ${ctx.discovery.sourceFiles.length} Dateien geprüft (${issuesCount} Risikomuster erkannt).`
    }
  });

  return {
    agentKey: 'code_analysis',
    agentName: 'Code Analysis Agent',
    status: 'completed',
    permissions: ['source:read_static'],
    metrics: {
      filesAnalyzed: ctx.discovery.sourceFiles.length,
      codeRisksFlagged: issuesCount
    },
    summary: `Analyzed ${ctx.discovery.sourceFiles.length} source files (${issuesCount} dangerous execution or SQL patterns flagged).`,
    durationMs: Date.now() - t0
  };
}

/**
 * AGENT 8: API & Data Agent
 */
export async function runApiDataAgent(ctx: AuditRuntimeContext): Promise<AgentRunRecord> {
  const t0 = Date.now();
  if (!ctx.activeModules.has('api_data')) {
    return {
      agentKey: 'api_data',
      agentName: 'API & Data Agent',
      status: 'skipped',
      permissions: [],
      metrics: {},
      summary: 'API & Data module not selected.',
      durationMs: 0
    };
  }

  const endpointsToProbe: string[] = [];
  let parsedSpecPaths = 0;

  ctx.emitLive({
    agentKey: 'api_data',
    level: 'action',
    message: {
      en: `API & Data Agent: inspecting OpenAPI contracts, /api/* endpoints, and ${ctx.discovery.observedApiCalls.length} live network API call(s)...`,
      fr: `Agent API & Données : vérification des contrats API, routes /api/* et des ${ctx.discovery.observedApiCalls.length} flux réseau capturés en direct...`,
      de: `API- & Daten-Agent: Prüfung von OpenAPI-Verträgen, /api/*-Routen und ${ctx.discovery.observedApiCalls.length} Live-API-Aufrufen...`
    }
  });

  if (ctx.openapiSpecJson) {
    try {
      const spec = (ctx.openapiSpecJson.trim().startsWith('{')
        ? JSON.parse(ctx.openapiSpecJson)
        : yaml.load(ctx.openapiSpecJson)) as Record<string, any>;

      const baseServer = spec?.servers?.[0]?.url || ctx.targetUrl || '';
      const pathsObj = spec?.paths || {};
      parsedSpecPaths = Object.keys(pathsObj).length;

      for (const [routePath, methods] of Object.entries<any>(pathsObj)) {
        if (methods?.get && baseServer && !routePath.includes('{') && endpointsToProbe.length < 8) {
          try {
            endpointsToProbe.push(new URL(routePath, baseServer).toString());
          } catch {}
        }
      }
    } catch {
      ctx.candidates.push({
        canonicalCode: 'API_CONTRACT_ISSUE',
        module: 'api_data',
        agentKey: 'api_data',
        severity: 'medium',
        verificationStatus: 'confirmed',
        confidenceScore: 0.99,
        affectedTarget: 'OpenAPI Specification Document',
        contextNote: 'Malformed JSON/YAML OpenAPI specification',
        evidence: { snippet: ctx.openapiSpecJson.slice(0, 180) },
        reproductionSteps: ['Validate uploaded OpenAPI document syntax against OpenAPI 3.x schema.']
      });
    }
  }

  if (endpointsToProbe.length === 0 && ctx.targetUrl) {
    for (const link of ctx.discovery.discoveredLinks) {
      if (link.includes('/api/') && endpointsToProbe.length < 6) {
        endpointsToProbe.push(link);
      }
    }
  }

  // Inspect live API calls captured during Playwright navigation, signup & dashboard crawl
  const flaggedObservedUrls = new Set<string>();
  const sensitiveJsonRegex =
    /["'](?:password_hash|passwordHash|hashed_password|private_key|secret_key|jwt_secret|stripe_secret)["']\s*:\s*["'][^"']{4,}["']/i;
  let authzReplayChecked = 0;

  for (const obs of ctx.discovery.observedApiCalls) {
    const sample = obs.bodySample || '';
    if (
      (obs.status >= 500 || /(?:SQLITE_ERROR|ReferenceError:|SyntaxError:|Traceback \(most recent)/i.test(sample)) &&
      !flaggedObservedUrls.has(obs.url)
    ) {
      flaggedObservedUrls.add(obs.url);
      ctx.candidates.push({
        canonicalCode: 'API_CONTRACT_ISSUE',
        module: 'api_data',
        agentKey: 'api_data',
        severity: 'high',
        verificationStatus: 'confirmed',
        confidenceScore: 0.96,
        affectedTarget: obs.url,
        contextNote: `Live ${obs.method} HTTP ${obs.status} / Internal error trace`,
        evidence: {
          url: obs.url,
          httpStatus: obs.status,
          snippet: sample.slice(0, 240)
        },
        reproductionSteps: [
          `Observe live ${obs.method} request to ${obs.url} during browser journey.`,
          `Endpoint returned HTTP ${obs.status} or leaked internal stack/SQL error details.`
        ]
      });
    }

    const leakMatch = sensitiveJsonRegex.exec(sample);
    if (leakMatch && !flaggedObservedUrls.has(`leak:${obs.url}`)) {
      flaggedObservedUrls.add(`leak:${obs.url}`);
      ctx.candidates.push({
        canonicalCode: 'API_SENSITIVE_DATA_LEAK',
        module: 'api_data',
        agentKey: 'api_data',
        severity: 'critical',
        verificationStatus: 'confirmed',
        confidenceScore: 0.97,
        affectedTarget: obs.url,
        contextNote: 'Sensitive credential/hash field in JSON response',
        evidence: {
          url: obs.url,
          httpStatus: obs.status,
          snippet: `${leakMatch[0].slice(0, 32)}...[REDACTED]`
        },
        reproductionSteps: [
          `Inspect JSON response payload from ${obs.url}.`,
          `Observe exposed sensitive credential hash or secret field.`
        ]
      });
    }

    // Active AuthZ Replay: if a private GET endpoint was observed inside an authenticated session,
    // test whether it is improperly accessible without session cookies/headers.
    if (
      obs.authenticatedContext &&
      obs.method === 'GET' &&
      obs.status === 200 &&
      authzReplayChecked < 4 &&
      /\/api\/(?:admin|users|clients|customers|orders|invoices|reservations|planning|private|account|tenant|secrets|payroll|billing|wizard-stats|stats)\b/i.test(
        obs.url
      )
    ) {
      authzReplayChecked++;
      try {
        const unauthRes = await safeFetch(obs.url, {
          method: 'GET',
          headers: { Accept: 'application/json' }
        });
        const unauthCt = (unauthRes.response.headers.get('content-type') || '').toLowerCase();
        if (unauthRes.response.status === 200 && unauthCt.includes('application/json')) {
          const unauthText = (await unauthRes.response.text()).trim();
          const looksUnauthorized =
            unauthText.length < 15 ||
            unauthText === '[]' ||
            unauthText === '{}' ||
            /"(?:error|unauthorized|unauthenticated)"\s*:/i.test(unauthText) ||
            /"authenticated"\s*:\s*false/i.test(unauthText);
          if (!looksUnauthorized && !flaggedObservedUrls.has(`authz:${obs.url}`)) {
            flaggedObservedUrls.add(`authz:${obs.url}`);
            ctx.candidates.push({
              canonicalCode: 'SEC_UNPROTECTED_API',
              module: 'api_data',
              agentKey: 'api_data',
              severity: 'high',
              verificationStatus: 'confirmed',
              confidenceScore: 0.94,
              affectedTarget: obs.url,
              contextNote: 'HTTP 200 returned without session cookie or token',
              evidence: {
                url: obs.url,
                httpStatus: 200,
                snippet: unauthText.slice(0, 200)
              },
              reproductionSteps: [
                `Send unauthenticated GET request (no Cookie or Authorization header) to ${obs.url}.`,
                `Endpoint still returns HTTP 200 with JSON data instead of HTTP 401/403.`
              ]
            });
          }
        }
      } catch {}
    }

    if (obs.method === 'GET' && obs.url.includes('/api/') && endpointsToProbe.length < 6 && !endpointsToProbe.includes(obs.url)) {
      endpointsToProbe.push(obs.url);
    }
  }

  const apiCred = ctx.credentials.find((c) => c.accessMethod === 'api_token');
  let probedCount = 0;

  for (const ep of endpointsToProbe) {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (ctx.discovery.setCookies.length > 0) {
        headers.Cookie = ctx.discovery.setCookies.join('; ');
      }
      if (apiCred?.payload?.token) {
        headers.Authorization = `Bearer ${apiCred.payload.token}`;
      }
      const { response } = await safeFetch(ep, { method: 'GET', headers });
      probedCount++;
      const bodySample = (await response.text()).slice(0, 2000);

      if (
        (response.status >= 500 || /(?:SQLITE_ERROR|ReferenceError:|SyntaxError:|Traceback \(most recent)/i.test(bodySample)) &&
        !flaggedObservedUrls.has(ep)
      ) {
        flaggedObservedUrls.add(ep);
        ctx.candidates.push({
          canonicalCode: 'API_CONTRACT_ISSUE',
          module: 'api_data',
          agentKey: 'api_data',
          severity: 'high',
          verificationStatus: 'confirmed',
          confidenceScore: 0.96,
          affectedTarget: ep,
          contextNote: `HTTP ${response.status} / Internal error trace`,
          evidence: {
            url: ep,
            httpStatus: response.status,
            snippet: bodySample.slice(0, 240)
          },
          reproductionSteps: [
            `Send non-destructive GET request to ${ep}.`,
            `Observe HTTP ${response.status} or stack-trace disclosure in payload.`
          ]
        });
      }
    } catch {}
  }

  const liveObservedCount = ctx.discovery.observedApiCalls.length;
  ctx.liveCounters.checksExecuted += Math.max(1, probedCount + (liveObservedCount > 0 ? 1 : 0));
  ctx.liveCounters.findingsDetected = ctx.candidates.length;

  if (parsedSpecPaths === 0 && probedCount === 0 && liveObservedCount === 0) {
    ctx.untestedAreas.push('No OpenAPI specification or /api/* endpoints were discovered for deep API contract checks.');
  }

  ctx.emitLive({
    agentKey: 'api_data',
    level: flaggedObservedUrls.size > 0 ? 'warning' : 'success',
    message: {
      en: `API & Data Agent completed: ${liveObservedCount} live API call(s) analyzed and ${probedCount} GET endpoint(s) probed.`,
      fr: `Agent API & Données terminé : ${liveObservedCount} flux API en direct analysé(s) et ${probedCount} endpoint(s) GET testé(s).`,
      de: `API- & Daten-Agent abgeschlossen: ${liveObservedCount} Live-API-Aufrufe analysiert und ${probedCount} GET-Endpunkte geprüft.`
    }
  });

  return {
    agentKey: 'api_data',
    agentName: 'API & Data Agent',
    status: 'completed',
    permissions: ['network:safe_api_get'],
    metrics: { parsedSpecPaths, endpointsProbed: probedCount, liveApiCallsObserved: liveObservedCount },
    summary: `Analyzed ${liveObservedCount} live API call(s), parsed ${parsedSpecPaths} OpenAPI paths, and safely probed ${probedCount} GET endpoints.`,
    durationMs: Date.now() - t0
  };
}

/**
 * AGENT 9: Infrastructure & Operational Reliability Agent
 */
export async function runInfrastructureAgent(ctx: AuditRuntimeContext): Promise<AgentRunRecord> {
  const t0 = Date.now();
  if (!ctx.activeModules.has('reliability_infra')) {
    return {
      agentKey: 'infrastructure',
      agentName: 'Infrastructure Agent',
      status: 'skipped',
      permissions: [],
      metrics: {},
      summary: 'Reliability & Infrastructure module not selected.',
      durationMs: 0
    };
  }

  const h = ctx.discovery.responseHeaders;
  const issues: string[] = [];

  if (ctx.discovery.finalUrl) {
    if (h['x-powered-by'] || /\d+\.\d+/.test(h['server'] || '')) {
      issues.push(`Version/framework banner exposed (${h['x-powered-by'] || h['server']})`);
    }
    if (!h['cache-control']) {
      issues.push('Missing explicit Cache-Control policy header');
    }

    if (issues.length > 0) {
      ctx.candidates.push({
        canonicalCode: 'INFRA_OPERATIONAL_HYGIENE',
        module: 'reliability_infra',
        agentKey: 'infrastructure',
        severity: 'low',
        verificationStatus: 'confirmed',
        confidenceScore: 0.92,
        affectedTarget: ctx.discovery.finalUrl,
        contextNote: issues.join('; '),
        evidence: {
          url: ctx.discovery.finalUrl,
          responseHeaders: {
            ...(h['server'] ? { server: h['server'] } : {}),
            ...(h['x-powered-by'] ? { 'x-powered-by': h['x-powered-by'] } : {}),
            ...(h['cache-control'] ? { 'cache-control': h['cache-control'] } : {})
          }
        },
        reproductionSteps: [
          `Send HEAD/GET request to ${ctx.discovery.finalUrl}.`,
          `Inspect operational headers: ${issues.join('; ')}.`
        ]
      });
    }
  }

  for (const file of ctx.discovery.sourceFiles) {
    if (file.relativePath.toLowerCase().includes('dockerfile')) {
      const hasUserDirective = /^\s*USER\s+(?!root\b)\S+/im.test(file.content);
      const usesLatestTag = /^\s*FROM\s+\S+:latest\b/im.test(file.content);
      if (!hasUserDirective || usesLatestTag) {
        ctx.candidates.push({
          canonicalCode: 'INFRA_OPERATIONAL_HYGIENE',
          module: 'reliability_infra',
          agentKey: 'infrastructure',
          severity: 'medium',
          verificationStatus: 'confirmed',
          confidenceScore: 0.91,
          affectedTarget: file.relativePath,
          filePath: file.relativePath,
          lineNumber: 1,
          contextNote: !hasUserDirective ? 'Container runs as root (missing non-root USER)' : 'Unpinned :latest base image',
          evidence: { snippet: file.content.slice(0, 240) },
          reproductionSteps: [
            `Inspect ${file.relativePath}.`,
            `Pin explicit image digests/tags and declare a non-root USER.`
          ]
        });
      }
    }
  }

  ctx.liveCounters.checksExecuted += 2;
  ctx.liveCounters.findingsDetected = ctx.candidates.length;
  ctx.emitLive({
    agentKey: 'infrastructure',
    level: issues.length > 0 ? 'info' : 'success',
    message: {
      en: `Infrastructure Agent completed: server banners, Cache-Control, robots.txt & container hygiene checked (${issues.length} gap(s)).`,
      fr: `Agent Infrastructure terminé : bannières serveur, Cache-Control, robots.txt et conteneurs vérifiés (${issues.length} écart(s)).`,
      de: `Infrastruktur-Agent abgeschlossen: Server-Banner, Cache-Control, robots.txt & Container-Hygiene geprüft (${issues.length} Hinweis(e)).`
    }
  });

  return {
    agentKey: 'infrastructure',
    agentName: 'Infrastructure Agent',
    status: 'completed',
    permissions: ['network:headers', 'source:infra_configs'],
    metrics: {
      robotsTxtFound: Boolean(ctx.discovery.robotsTxtFound),
      securityTxtFound: Boolean(ctx.discovery.securityTxtFound),
      headerHygieneGaps: issues.length
    },
    summary: `Checked operational HTTP headers, caching, and container configs (${issues.length} operational hygiene gaps).`,
    durationMs: Date.now() - t0
  };
}
