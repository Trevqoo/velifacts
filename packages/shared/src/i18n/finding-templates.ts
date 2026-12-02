import { LocalizedFindingCopy, SupportedLocale } from '../types';

export interface FindingTemplateEntry {
  code: string;
  cweId?: string;
  owaspCategory?: string;
  locales: Record<SupportedLocale, LocalizedFindingCopy>;
}

export const FINDING_TEMPLATES: Record<string, FindingTemplateEntry> = {
  SEC_MISSING_CSP: {
    code: 'SEC_MISSING_CSP',
    cweId: 'CWE-693',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Missing Content-Security-Policy (CSP) Header',
        explanation: 'The HTTP response does not define a Content-Security-Policy header, leaving the browser without script and frame origin restrictions.',
        businessImpact: 'Increases exposure to Cross-Site Scripting (XSS), malicious script injection, and unauthorized framing.',
        recommendation: 'Add a restrictive Content-Security-Policy header (e.g., default-src \'self\'; frame-ancestors \'none\'; object-src \'none\') on all HTML responses.'
      },
      fr: {
        title: 'En-tête Content-Security-Policy (CSP) manquant',
        explanation: 'La réponse HTTP ne définit aucun en-tête Content-Security-Policy, laissant le navigateur sans restriction sur l’origine des scripts et cadres.',
        businessImpact: 'Augmente l’exposition aux attaques Cross-Site Scripting (XSS), à l’injection de scripts tiers et au détournement d’interface.',
        recommendation: 'Configurez un en-tête Content-Security-Policy strict (ex. default-src \'self\'; frame-ancestors \'none\'; object-src \'none\') sur les réponses HTML.'
      },
      de: {
        title: 'Fehlender Content-Security-Policy (CSP) Header',
        explanation: 'Die HTTP-Antwort enthält keinen Content-Security-Policy-Header, wodurch Browser keine Herkunftsbeschränkungen für Skripte und Frames durchsetzen.',
        businessImpact: 'Erhöht das Risiko für Cross-Site-Scripting (XSS), bösartige Skript-Injektionen und Clickjacking.',
        recommendation: 'Setzen Sie einen restriktiven Content-Security-Policy-Header (z. B. default-src \'self\'; frame-ancestors \'none\'; object-src \'none\') für alle HTML-Antworten.'
      }
    }
  },
  SEC_MISSING_HSTS: {
    code: 'SEC_MISSING_HSTS',
    cweId: 'CWE-319',
    owaspCategory: 'A02:2021-Cryptographic Failures',
    locales: {
      en: {
        title: 'Missing Strict-Transport-Security (HSTS) Header',
        explanation: 'HTTPS responses omit the Strict-Transport-Security header, allowing browsers to attempt initial cleartext HTTP connections.',
        businessImpact: 'Users on untrusted networks may be vulnerable to SSL-stripping and downgrade attacks.',
        recommendation: 'Return Strict-Transport-Security: max-age=31536000; includeSubDomains on HTTPS endpoints.'
      },
      fr: {
        title: 'En-tête Strict-Transport-Security (HSTS) absent',
        explanation: 'Les réponses HTTPS omettent l’en-tête Strict-Transport-Security, permettant des tentatives initiales en HTTP non chiffré.',
        businessImpact: 'Expose les utilisateurs sur réseaux publics aux attaques de rétrogradation TLS (SSL-stripping).',
        recommendation: 'Ajoutez Strict-Transport-Security: max-age=31536000; includeSubDomains sur toutes les réponses HTTPS.'
      },
      de: {
        title: 'Fehlender Strict-Transport-Security (HSTS) Header',
        explanation: 'HTTPS-Antworten enthalten keinen Strict-Transport-Security-Header, sodass Browser unverschlüsselte Erstverbindungen zulassen.',
        businessImpact: 'Benutzer in unsicheren Netzwerken sind anfällig für SSL-Stripping- und Downgrade-Angriffe.',
        recommendation: 'Konfigurieren Sie Strict-Transport-Security: max-age=31536000; includeSubDomains für alle HTTPS-Endpunkte.'
      }
    }
  },
  SEC_MISSING_XFO: {
    code: 'SEC_MISSING_XFO',
    cweId: 'CWE-1021',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Missing Clickjacking Protection (X-Frame-Options / frame-ancestors)',
        explanation: 'Neither X-Frame-Options nor CSP frame-ancestors restricts third-party embedding of this page.',
        businessImpact: 'Attackers can embed the interface inside a transparent iframe to trick authenticated users into unintended actions.',
        recommendation: 'Set X-Frame-Options: DENY (or SAMEORIGIN) and include frame-ancestors \'none\' in Content-Security-Policy.'
      },
      fr: {
        title: 'Protection anti-Clickjacking absente (X-Frame-Options / frame-ancestors)',
        explanation: 'Ni X-Frame-Options ni la directive CSP frame-ancestors n’empêchent l’intégration de cette page dans un site tiers.',
        businessImpact: 'Un attaquant peut superposer une iframe invisible pour amener un utilisateur connecté à exécuter des actions involontaires.',
        recommendation: 'Définissez X-Frame-Options: DENY (ou SAMEORIGIN) et ajoutez frame-ancestors \'none\' dans votre politique CSP.'
      },
      de: {
        title: 'Fehlender Clickjacking-Schutz (X-Frame-Options / frame-ancestors)',
        explanation: 'Weder X-Frame-Options noch CSP frame-ancestors verhindern das Einbetten der Seite auf Drittseiten.',
        businessImpact: 'Angreifer können die Oberfläche in unsichtbare iFrames einbetten und Nutzer zu unbeabsichtigten Klicks verleiten.',
        recommendation: 'Setzen Sie X-Frame-Options: DENY (oder SAMEORIGIN) sowie frame-ancestors \'none\' in der CSP.'
      }
    }
  },
  SEC_MISSING_XCTO: {
    code: 'SEC_MISSING_XCTO',
    cweId: 'CWE-16',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Missing X-Content-Type-Options: nosniff Header',
        explanation: 'Browsers may MIME-sniff responses away from the declared Content-Type.',
        businessImpact: 'Uploaded or reflected payloads could be interpreted as executable scripts.',
        recommendation: 'Set X-Content-Type-Options: nosniff globally on HTTP responses.'
      },
      fr: {
        title: 'En-tête X-Content-Type-Options: nosniff manquant',
        explanation: 'Le navigateur peut deviner le type MIME réel au lieu de respecter strictement Content-Type.',
        businessImpact: 'Des fichiers ou contenus reflétés pourraient être interprétés comme du code exécutable.',
        recommendation: 'Ajoutez X-Content-Type-Options: nosniff sur l’ensemble des réponses HTTP.'
      },
      de: {
        title: 'Fehlender Header X-Content-Type-Options: nosniff',
        explanation: 'Browser können den deklarierten Content-Type durch MIME-Sniffing überschreiben.',
        businessImpact: 'Hochgeladene oder reflektierte Inhalte könnten als ausführbares Skript interpretiert werden.',
        recommendation: 'Setzen Sie global X-Content-Type-Options: nosniff für alle HTTP-Antworten.'
      }
    }
  },
  SEC_CORS_WILDCARD: {
    code: 'SEC_CORS_WILDCARD',
    cweId: 'CWE-942',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Overly Permissive CORS Policy (Access-Control-Allow-Origin: *)',
        explanation: 'The endpoint exposes cross-origin responses to any arbitrary origin via a wildcard Access-Control-Allow-Origin header.',
        businessImpact: 'Sensitive API payloads or authenticated state could be read by untrusted third-party origins if paired with weak token handling.',
        recommendation: 'Restrict Access-Control-Allow-Origin to an explicit allowlist of trusted application origins.'
      },
      fr: {
        title: 'Politique CORS trop permissive (Access-Control-Allow-Origin: *)',
        explanation: 'L’endpoint autorise n’importe quelle origine externe via le joker Access-Control-Allow-Origin: *.',
        businessImpact: 'Des données sensibles peuvent être lues par des sites tiers non approuvés.',
        recommendation: 'Limitez Access-Control-Allow-Origin à une liste blanche explicite de domaines autorisés.'
      },
      de: {
        title: 'Übermäßig offene CORS-Richtlinie (Access-Control-Allow-Origin: *)',
        explanation: 'Der Endpunkt erlaubt über den Platzhalter * Zugriffe von beliebigen fremden Domains.',
        businessImpact: 'Vertrauliche API-Antworten könnten durch nicht vertrauenswürdige Drittseiten ausgelesen werden.',
        recommendation: 'Beschränken Sie Access-Control-Allow-Origin auf eine explizite Positivliste vertrauenswürdiger Domains.'
      }
    }
  },
  SEC_INSECURE_COOKIE: {
    code: 'SEC_INSECURE_COOKIE',
    cweId: 'CWE-614',
    owaspCategory: 'A07:2021-Identification and Authentication Failures',
    locales: {
      en: {
        title: 'Session or Application Cookie Missing Security Attributes',
        explanation: 'A Set-Cookie header omits HttpOnly, Secure, or SameSite protection attributes.',
        businessImpact: 'Session cookies without HttpOnly can be stolen via XSS; missing SameSite increases CSRF exposure.',
        recommendation: 'Configure cookies with HttpOnly; Secure; SameSite=Lax (or Strict).'
      },
      fr: {
        title: 'Cookie applicatif dépourvu d’attributs de sécurité',
        explanation: 'Un en-tête Set-Cookie omet les attributs HttpOnly, Secure ou SameSite.',
        businessImpact: 'Un cookie de session sans HttpOnly est récupérable par script XSS ; l’absence de SameSite facilite les attaques CSRF.',
        recommendation: 'Ajoutez systématiquement les attributs HttpOnly; Secure; SameSite=Lax (ou Strict).'
      },
      de: {
        title: 'Cookie ohne erforderliche Sicherheitsattribute',
        explanation: 'Ein Set-Cookie-Header lässt HttpOnly-, Secure- oder SameSite-Attribute vermissen.',
        businessImpact: 'Session-Cookies ohne HttpOnly sind per XSS auslesbar; fehlendes SameSite erhöht das CSRF-Risiko.',
        recommendation: 'Setzen Sie für sensible Cookies stets HttpOnly; Secure; SameSite=Lax (oder Strict).'
      }
    }
  },
  SEC_OSV_VULNERABILITY: {
    code: 'SEC_OSV_VULNERABILITY',
    cweId: 'CWE-1395',
    owaspCategory: 'A06:2021-Vulnerable and Outdated Components',
    locales: {
      en: {
        title: 'Known Vulnerable Open-Source Dependency Detected (OSV)',
        explanation: 'A declared package version matches a published security advisory in the Open Source Vulnerabilities (OSV.dev) database.',
        businessImpact: 'Exploitable third-party package flaws can compromise server integrity, availability, or confidential data.',
        recommendation: 'Upgrade the affected dependency to the patched version listed in the evidence block and regenerate your lockfile.'
      },
      fr: {
        title: 'Dépendance open-source vulnérable détectée (OSV)',
        explanation: 'Une version de paquet déclarée correspond à un avis de sécurité publié dans la base OSV.dev.',
        businessImpact: 'Une faille connue dans une bibliothèque tierce peut compromettre la disponibilité ou l’intégrité du système.',
        recommendation: 'Mettez à jour la dépendance vers la version corrigée indiquée dans les preuves et régénérez le fichier lock.'
      },
      de: {
        title: 'Verwundbare Open-Source-Abhängigkeit erkannt (OSV)',
        explanation: 'Eine verwendete Paketversion ist in der OSV.dev-Schwachstellendatenbank als verwundbar gelistet.',
        businessImpact: 'Bekannte Schwachstellen in Drittpaketen gefährden Systemintegrität, Verfügbarkeit oder Datenschutz.',
        recommendation: 'Aktualisieren Sie das betroffene Paket auf die im Nachweis genannte gepatchte Version und erneuern Sie das Lockfile.'
      }
    }
  },
  SEC_EXPOSED_SECRET: {
    code: 'SEC_EXPOSED_SECRET',
    cweId: 'CWE-798',
    owaspCategory: 'A07:2021-Identification and Authentication Failures',
    locales: {
      en: {
        title: 'Hardcoded Secret or Credential Pattern in Source / Response',
        explanation: 'High-entropy credential syntax (API key, private key, or secret token assignment) was detected in source code or client-accessible content.',
        businessImpact: 'Exposed credentials allow unauthorized actors to impersonate services, access databases, or incur cloud charges.',
        recommendation: 'Immediately revoke and rotate the exposed credential, remove it from source history, and load secrets exclusively via server environment variables.'
      },
      fr: {
        title: 'Secret ou clé d’API codé en dur détecté',
        explanation: 'Un motif d’identifiant sensible (clé API, clé privée ou jeton secret) a été détecté dans le code source ou une ressource exposée.',
        businessImpact: 'La divulgation de secrets permet un accès non autorisé aux API, bases de données ou services cloud.',
        recommendation: 'Révoquez et renouvelez immédiatement la clé, supprimez-la du code et injectez vos secrets via un gestionnaire sécurisé ou des variables d’environnement.'
      },
      de: {
        title: 'Hartcodiertes Geheimnis oder API-Schlüssel gefunden',
        explanation: 'Im Quellcode oder einer abrufbaren Ressource wurde ein Muster für API-Schlüssel, private Schlüssel oder geheime Tokens erkannt.',
        businessImpact: 'Offengelegte Zugangsdaten ermöglichen unbefugten Zugriff auf Dienste, Datenbanken und Cloud-Ressourcen.',
        recommendation: 'Widerrufen und rotieren Sie den Schlüssel sofort, entfernen Sie ihn aus dem Repository und laden Sie Secrets ausschließlich über sichere Umgebungsvariablen.'
      }
    }
  },
  CODE_DANGEROUS_EXECUTION: {
    code: 'CODE_DANGEROUS_EXECUTION',
    cweId: 'CWE-95',
    owaspCategory: 'A03:2021-Injection',
    locales: {
      en: {
        title: 'Unsafe Dynamic Code or Unsanitized HTML Execution Sink',
        explanation: 'Source inspection identified eval(), Function(), child_process shell interpolation, or unsanitized innerHTML/dangerouslySetInnerHTML usage.',
        businessImpact: 'Creates direct pathways for Remote Code Execution (RCE) or DOM-based Cross-Site Scripting (XSS) if user-controlled data reaches the sink.',
        recommendation: 'Replace eval/Function with structured parsers, parameterize OS commands with execFile, and sanitize or escape HTML output.'
      },
      fr: {
        title: 'Exécution dynamique risquée ou injection HTML non assainie',
        explanation: 'L’analyse statique a relevé l’usage de eval(), Function(), d’interpolation shell ou de innerHTML/dangerouslySetInnerHTML sans assainissement.',
        businessImpact: 'Ouvre un risque d’exécution de code à distance (RCE) ou de XSS basé sur le DOM si une entrée utilisateur atteint ce point.',
        recommendation: 'Remplacez eval/Function par un parseur sûr, utilisez execFile avec arguments séparés et échappez systématiquement le HTML.'
      },
      de: {
        title: 'Unsichere dynamische Codeausführung oder ungefilterte HTML-Senke',
        explanation: 'Die statische Analyse hat eval(), Function(), Shell-Interpolation oder ungefiltertes innerHTML/dangerouslySetInnerHTML erkannt.',
        businessImpact: 'Ermöglicht potenziell Remote Code Execution (RCE) oder DOM-basiertes XSS bei Benutzereingaben.',
        recommendation: 'Ersetzen Sie eval/Function durch sichere Parser, nutzen Sie parametrisierte Aufrufe und bereinigen Sie HTML-Ausgaben.'
      }
    }
  },
  CODE_SQL_CONCAT: {
    code: 'CODE_SQL_CONCAT',
    cweId: 'CWE-89',
    owaspCategory: 'A03:2021-Injection',
    locales: {
      en: {
        title: 'Potential SQL String Concatenation / Template Interpolation',
        explanation: 'A raw SQL statement constructs query clauses via direct string concatenation or template interpolation rather than bound parameters.',
        businessImpact: 'Attackers could manipulate SQL predicates to read, modify, or delete unauthorized database records.',
        recommendation: 'Convert all SQL statements to parameterized queries ($1, ?) or typed query builders.'
      },
      fr: {
        title: 'Concaténation directe de requête SQL détectée',
        explanation: 'Une requête SQL est construite par concaténation ou interpolation de chaîne au lieu de paramètres préparés.',
        businessImpact: 'Risque critique d’injection SQL permettant la lecture ou l’altération de données sensibles.',
        recommendation: 'Utilisez exclusivement des requêtes préparées paramétrées ($1, ?).'
      },
      de: {
        title: 'Potenzielle SQL-String-Verkettung erkannt',
        explanation: 'Eine SQL-Abfrage wird mittels direkter String-Interpolation statt gebundener Parameter zusammengesetzt.',
        businessImpact: 'Hohes Risiko für SQL-Injection mit unbefugtem Lese- oder Schreibzugriff auf Datenbankdaten.',
        recommendation: 'Stellen Sie sämtliche Abfragen auf parametrisierte Prepared Statements ($1, ?) um.'
      }
    }
  },
  FUNC_HTTP_ERROR: {
    code: 'FUNC_HTTP_ERROR',
    cweId: 'CWE-755',
    locales: {
      en: {
        title: 'Page or Critical Subresource Returned HTTP Error Status',
        explanation: 'During browser navigation, the primary document or required subresource returned a 4xx or 5xx HTTP status.',
        businessImpact: 'Users encounter broken pages, missing functionality, or degraded workflows.',
        recommendation: 'Inspect server logs and routing rules for the failing URL and ensure valid handlers and error boundaries exist.'
      },
      fr: {
        title: 'Erreur HTTP (4xx/5xx) sur la page ou une ressource critique',
        explanation: 'Lors de la navigation réelle, le document principal ou une sous-ressource a renvoyé un statut HTTP d’erreur.',
        businessImpact: 'Les utilisateurs subissent des pages inaccessibles ou des fonctionnalités interrompues.',
        recommendation: 'Vérifiez le routage serveur et les journaux d’erreurs pour l’URL signalée.'
      },
      de: {
        title: 'HTTP-Fehlerstatus (4xx/5xx) bei Seitenaufruf oder Ressource',
        explanation: 'Während der Browsernavigation lieferte das Hauptdokument oder eine wichtige Ressource einen 4xx/5xx-Statuscode.',
        businessImpact: 'Nutzer erleben defekte Seiten, fehlende Inhalte oder abgebrochene Arbeitsabläufe.',
        recommendation: 'Prüfen Sie Server-Routing und Fehlerprotokolle für die betroffene URL.'
      }
    }
  },
  FUNC_BROKEN_LINK: {
    code: 'FUNC_BROKEN_LINK',
    locales: {
      en: {
        title: 'Broken Navigation Link Detected',
        explanation: 'An anchor link discovered on the page resolved to an unreachable destination or HTTP 4xx/5xx status.',
        businessImpact: 'Disrupts customer navigation, harms user trust, and negatively impacts search engine crawlability.',
        recommendation: 'Update or remove the dead href target and add automated link verification in CI.'
      },
      fr: {
        title: 'Lien de navigation cassé détecté',
        explanation: 'Un lien hypertexte présent sur la page pointe vers une cible inaccessible ou renvoie un code HTTP 4xx/5xx.',
        businessImpact: 'Interrompt le parcours client, nuit à la crédibilité du site et pénalise l’indexation SEO.',
        recommendation: 'Corrigez ou retirez la cible href obsolète.'
      },
      de: {
        title: 'Defekter Navigationslink erkannt',
        explanation: 'Ein auf der Seite gefundener Link verweist auf ein nicht erreichbares Ziel oder liefert HTTP 4xx/5xx.',
        businessImpact: 'Unterbricht die Benutzerführung, mindert das Vertrauen und verschlechtert das Suchmaschinen-Crawling.',
        recommendation: 'Aktualisieren oder entfernen Sie das fehlerhafte Linkziel.'
      }
    }
  },
  FUNC_PAGE_EXCEPTION: {
    code: 'FUNC_PAGE_EXCEPTION',
    locales: {
      en: {
        title: 'Uncaught Client-Side JavaScript Runtime Exception',
        explanation: 'Playwright captured an unhandled runtime error or console error during page load or interaction.',
        businessImpact: 'Uncaught client exceptions can freeze UI components, block form submissions, and leave screens blank.',
        recommendation: 'Fix the underlying null/reference error shown in the stack trace and wrap UI trees in error boundaries.'
      },
      fr: {
        title: 'Exception JavaScript client non interceptée',
        explanation: 'Playwright a capturé une erreur d’exécution JavaScript non gérée lors du chargement ou d’une interaction.',
        businessImpact: 'Peut bloquer les composants interactifs, empêcher la validation des formulaires ou provoquer un écran vide.',
        recommendation: 'Corrigez l’erreur indiquée dans la trace et ajoutez des Error Boundaries sur l’interface.'
      },
      de: {
        title: 'Unbehandelte clientseitige JavaScript-Ausnahme',
        explanation: 'Playwright hat während des Ladens oder der Interaktion einen unbehandelten Laufzeitfehler aufgezeichnet.',
        businessImpact: 'Unbehandelte Ausnahmen können UI-Komponenten blockieren und Formularaktionen verhindern.',
        recommendation: 'Beheben Sie den im Stacktrace dokumentierten Fehler und sichern Sie Komponenten mit Error Boundaries ab.'
      }
    }
  },
  PERF_SLOW_RESPONSE: {
    code: 'PERF_SLOW_RESPONSE',
    locales: {
      en: {
        title: 'Elevated Page Load or Time-to-First-Byte (TTFB) Latency',
        explanation: 'Measured browser navigation timing exceeded recommended responsiveness thresholds.',
        businessImpact: 'Slow initial rendering increases bounce rates and lowers conversion, especially on mobile networks.',
        recommendation: 'Optimize backend query caching, enable CDN edge caching, compress payloads, and defer non-critical scripts.'
      },
      fr: {
        title: 'Temps de réponse (TTFB) ou chargement global élevé',
        explanation: 'Les mesures Navigation Timing dépassent les seuils recommandés de réactivité.',
        businessImpact: 'Un affichage lent augmente le taux de rebond et dégrade la conversion, particulièrement sur mobile.',
        recommendation: 'Optimisez le cache serveur/CDN, activez la compression Brotli/Gzip et différez les scripts non critiques.'
      },
      de: {
        title: 'Erhöhte Ladezeit oder Time-to-First-Byte (TTFB)',
        explanation: 'Die gemessenen Browser-Timing-Werte überschreiten die empfohlenen Schwellenwerte.',
        businessImpact: 'Langsame Ladezeiten erhöhen die Absprungrate und senken die Konversionsrate insbesondere auf Mobilgeräten.',
        recommendation: 'Optimieren Sie Server- und CDN-Caching, aktivieren Sie Komprimierung und laden Sie nicht-kritische Skripte verzögert.'
      }
    }
  },
  PERF_HEAVY_PAYLOAD: {
    code: 'PERF_HEAVY_PAYLOAD',
    locales: {
      en: {
        title: 'Excessive Page Resource Transfer Weight',
        explanation: 'Total transferred bytes or individual unoptimized assets exceed lightweight web performance budgets.',
        businessImpact: 'Consumes mobile data quotas and slows rendering on mid-tier smartphones.',
        recommendation: 'Serve modern WebP/AVIF images, split JavaScript bundles, and tree-shake unused libraries.'
      },
      fr: {
        title: 'Poids total des ressources transférées excessif',
        explanation: 'Le volume d’octets transférés dépasse le budget de performance recommandé.',
        businessImpact: 'Ralentit fortement le rendu sur réseaux mobiles et appareils intermédiaires.',
        recommendation: 'Convertissez les images en WebP/AVIF, découpez les bundles JS et supprimez le code inutilisé.'
      },
      de: {
        title: 'Überhöhtes Übertragungsvolumen der Seitenressourcen',
        explanation: 'Das gesamte Datenvolumen überschreitet das empfohlene Performance-Budget.',
        businessImpact: 'Belastet mobile Datenverbindungen und verzögert den Seitenaufbau spürbar.',
        recommendation: 'Nutzen Sie moderne Bildformate (WebP/AVIF), Code-Splitting und entfernen Sie ungenutzte Abhängigkeiten.'
      }
    }
  },
  MOB_HORIZONTAL_OVERFLOW: {
    code: 'MOB_HORIZONTAL_OVERFLOW',
    locales: {
      en: {
        title: 'Mobile Viewport Horizontal Layout Overflow (390px)',
        explanation: 'At 390×844 smartphone resolution, document scrollWidth exceeds viewport innerWidth, causing unintended horizontal scrolling or clipped controls.',
        businessImpact: 'Breaks mobile usability and hides primary call-to-action buttons or table data on smartphones.',
        recommendation: 'Replace fixed pixel widths with responsive max-width: 100%, flex-wrap, or horizontally scrollable table containers.'
      },
      fr: {
        title: 'Débordement horizontal de mise en page sur mobile (390px)',
        explanation: 'À la résolution smartphone 390×844, la largeur du document dépasse la fenêtre (scrollWidth > innerWidth), provoquant un défilement horizontal parasite.',
        businessImpact: 'Dégrade fortement l’ergonomie mobile et tronque des boutons ou contenus essentiels.',
        recommendation: 'Remplacez les largeurs fixes en pixels par max-width: 100%, flex-wrap ou des conteneurs responsives.'
      },
      de: {
        title: 'Horizontales Layout-Überlaufen auf Mobilgeräten (390px)',
        explanation: 'Bei einer Smartphone-Auflösung von 390×844 überschreitet scrollWidth die Viewport-Breite und erzwingt horizontales Scrollen.',
        businessImpact: 'Beeinträchtigt die mobile Bedienbarkeit erheblich und schneidet wichtige Bedienelemente ab.',
        recommendation: 'Ersetzen Sie feste Pixelbreiten durch max-width: 100%, flex-wrap oder responsive Container.'
      }
    }
  },
  MOB_SMALL_TAP_TARGET: {
    code: 'MOB_SMALL_TAP_TARGET',
    locales: {
      en: {
        title: 'Undersized Touch Targets on Mobile Viewport',
        explanation: 'Interactive buttons or links rendered smaller than recommended touch dimensions (< 32px height/width) on mobile.',
        businessImpact: 'Causes frustrating mis-taps and accessibility barriers for thumb navigation on phones.',
        recommendation: 'Ensure interactive controls have at least 44×44 CSS pixels of hit area or adequate spacing.'
      },
      fr: {
        title: 'Cibles tactiles trop petites sur mobile',
        explanation: 'Des boutons ou liens interactifs affichent des dimensions inférieures au seuil tactile confortable (< 32px) sur smartphone.',
        businessImpact: 'Provoque des erreurs de saisie tactile et pénalise l’accessibilité mobile.',
        recommendation: 'Garantissez une zone cliquable minimale recommandée de 44×44 px CSS.'
      },
      de: {
        title: 'Zu kleine Touch-Ziele in der mobilen Ansicht',
        explanation: 'Interaktive Schaltflächen oder Links unterschreiten auf Mobilgeräten die empfohlene Mindestgröße (< 32px).',
        businessImpact: 'Führt zu Fehleingaben bei der Daumenbedienung und erschwert die mobile Nutzung.',
        recommendation: 'Stellen Sie für interaktive Elemente eine Touch-Fläche von mindestens 44×44 CSS-Pixeln sicher.'
      }
    }
  },
  MOB_MISSING_VIEWPORT: {
    code: 'MOB_MISSING_VIEWPORT',
    locales: {
      en: {
        title: 'Missing or Misconfigured Responsive Viewport Meta Tag',
        explanation: 'The HTML head lacks <meta name="viewport" content="width=device-width, initial-scale=1">.',
        businessImpact: 'Mobile browsers render the desktop layout zoomed out, making text unreadable without pinching.',
        recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> inside <head>.'
      },
      fr: {
        title: 'Balise meta viewport responsive absente ou incorrecte',
        explanation: 'L’en-tête HTML ne contient pas <meta name="viewport" content="width=device-width, initial-scale=1">.',
        businessImpact: 'Les navigateurs mobiles réduisent la page bureau, rendant le texte illisible sans zoom manuel.',
        recommendation: 'Ajoutez <meta name="viewport" content="width=device-width, initial-scale=1"> dans <head>.'
      },
      de: {
        title: 'Fehlender oder falsch konfigurierter Viewport-Meta-Tag',
        explanation: 'Im HTML-Head fehlt <meta name="viewport" content="width=device-width, initial-scale=1">.',
        businessImpact: 'Mobile Browser skalieren das Desktop-Layout verkleinert, wodurch Texte kaum lesbar sind.',
        recommendation: 'Ergänzen Sie <meta name="viewport" content="width=device-width, initial-scale=1"> im <head>.'
      }
    }
  },
  A11Y_AXE_VIOLATION: {
    code: 'A11Y_AXE_VIOLATION',
    locales: {
      en: {
        title: 'WCAG 2.1 Accessibility Rule Violation (Axe-Core Verified)',
        explanation: 'Automated WCAG 2.1 Level A/AA inspection via @axe-core/playwright detected DOM elements violating accessibility semantics or contrast requirements.',
        businessImpact: 'Prevents screen-reader and keyboard users from operating the product and creates regulatory accessibility risk (EAA / ADA / RGAA).',
        recommendation: 'Apply Aria/label/contrast fixes to the selectors listed in the canonical evidence payload.'
      },
      fr: {
        title: 'Violation d’accessibilité WCAG 2.1 vérifiée (Axe-Core)',
        explanation: 'L’analyse WCAG 2.1 A/AA via @axe-core/playwright a identifié des éléments non conformes aux exigences sémantiques ou de contraste.',
        businessImpact: 'Bloque les utilisateurs de lecteurs d’écran ou navigation clavier et expose à des risques de conformité (RGAA / EAA).',
        recommendation: 'Corrigez les attributs ARIA, libellés de formulaires ou contrastes sur les sélecteurs listés dans les preuves.'
      },
      de: {
        title: 'Verstoß gegen WCAG 2.1 Barrierefreiheit (Axe-Core verifiziert)',
        explanation: 'Die automatisierte WCAG-2.1-A/AA-Prüfung mit @axe-core/playwright hat Elemente mit Semantik- oder Kontrastmängeln festgestellt.',
        businessImpact: 'Schränkt Screenreader- und Tastaturnutzer ein und birgt rechtliche Risiken (BFSG / EAA).',
        recommendation: 'Beheben Sie fehlende Labels, ARIA-Attribute oder Kontrastwerte an den dokumentierten Selektoren.'
      }
    }
  },
  SEO_METADATA_GAP: {
    code: 'SEO_METADATA_GAP',
    locales: {
      en: {
        title: 'Incomplete Technical SEO & Semantic Document Metadata',
        explanation: 'The page is missing one or more foundational SEO attributes (document title, meta description, html[lang], canonical link, or primary H1 heading).',
        businessImpact: 'Reduces search visibility, click-through clarity in search snippets, and assistive language detection.',
        recommendation: 'Provide a descriptive <title>, <meta name="description">, <html lang="...">, canonical link, and a single clear <h1>.'
      },
      fr: {
        title: 'Métadonnées SEO techniques ou structure sémantique incomplètes',
        explanation: 'Il manque à la page un ou plusieurs attributs essentiels (balise title, meta description, attribut html[lang], lien canonique ou titre H1).',
        businessImpact: 'Réduit la visibilité dans les moteurs de recherche et nuit à la détection de langue par les technologies d’assistance.',
        recommendation: 'Renseignez <title>, <meta name="description">, <html lang="...">, un lien canonical et un titre principal <h1>.'
      },
      de: {
        title: 'Unvollständige technische SEO- und Dokument-Metadaten',
        explanation: 'Der Seite fehlen grundlegende Attribute wie <title>, Meta-Description, html[lang], Canonical-Link oder eine eindeutige H1-Überschrift.',
        businessImpact: 'Mindert die Sichtbarkeit in Suchmaschinen sowie die korrekte Spracherkennung durch Hilfstechnologien.',
        recommendation: 'Ergänzen Sie aussagekräftige Angaben für <title>, <meta name="description">, <html lang="...">, Canonical-Tag und <h1>.'
      }
    }
  },
  API_CONTRACT_ISSUE: {
    code: 'API_CONTRACT_ISSUE',
    cweId: 'CWE-200',
    locales: {
      en: {
        title: 'API Contract Deviation, Error Status, or Stack Trace Exposure',
        explanation: 'An audited API endpoint returned an unexpected status code, mismatched Content-Type, unauthenticated sensitive data, or verbose internal stack trace.',
        businessImpact: 'Breaks API consumers and leaks internal implementation paths to potential attackers.',
        recommendation: 'Enforce strict response schemas, authentication middleware, and sanitized error responses in production.'
      },
      fr: {
        title: 'Écart de contrat API, statut d’erreur ou fuite de trace technique',
        explanation: 'Un endpoint API audité a renvoyé un code inattendu, un Content-Type incohérent, des données non protégées ou une trace interne détaillée.',
        businessImpact: 'Casse les intégrations clientes et divulgue des détails internes d’architecture.',
        recommendation: 'Appliquez une validation stricte des schémas, un contrôle d’accès systématique et des erreurs génériques en production.'
      },
      de: {
        title: 'API-Vertragsabweichung, Fehlerstatus oder Stacktrace-Offenlegung',
        explanation: 'Ein geprüfter API-Endpunkt lieferte einen unerwarteten Statuscode, abweichenden Content-Type oder interne Fehlerdetails.',
        businessImpact: 'Stört API-Integrationen und legt Angreifern interne Systempfade offen.',
        recommendation: 'Setzen Sie strikte Schema-Validierung, Authentifizierungs-Middleware und bereinigte Fehlermeldungen ein.'
      }
    }
  },
  INFRA_OPERATIONAL_HYGIENE: {
    code: 'INFRA_OPERATIONAL_HYGIENE',
    locales: {
      en: {
        title: 'Infrastructure Header Disclosure, Compression, or Container Hardening Gap',
        explanation: 'Inspection detected verbose Server/X-Powered-By version banners, missing HTTP compression, or unhardened container configuration (e.g., root user).',
        businessImpact: 'Aids reconnaissance of exact framework versions or increases bandwidth costs and container blast radius.',
        recommendation: 'Disable X-Powered-By/Server version tokens, enable Brotli/Gzip compression, and run containers as non-root.'
      },
      fr: {
        title: 'Défaut d’hygiène infrastructure (bannière serveur, compression ou conteneur)',
        explanation: 'L’inspection a relevé la divulgation Server/X-Powered-By, l’absence de compression HTTP ou un conteneur s’exécutant en root.',
        businessImpact: 'Facilite la reconnaissance des versions logicielles, alourdit la bande passante ou élargit la surface d’attaque.',
        recommendation: 'Masquez X-Powered-By/Server, activez Brotli/Gzip et exécutez vos conteneurs avec un utilisateur non-root.'
      },
      de: {
        title: 'Infrastruktur-Optimierungsbedarf (Versionsbanner, Komprimierung oder Container-Härtung)',
        explanation: 'Erkannt wurden offengelegte Server/X-Powered-By-Header, fehlende HTTP-Komprimierung oder Container ohne Non-Root-User.',
        businessImpact: 'Erleichtert Angreifern die Versionserkennung, erhöht Bandbreitenkosten oder vergrößert das Container-Risiko.',
        recommendation: 'Deaktivieren Sie X-Powered-By/Versionsbanner, aktivieren Sie Brotli/Gzip und betreiben Sie Container als Non-Root.'
      }
    }
  },
  BETA_SCENARIO_FAILURE: {
    code: 'BETA_SCENARIO_FAILURE',
    locales: {
      en: {
        title: 'Beta Feature Scenario Verification Failure',
        explanation: 'An automated pre-release Beta Feature scenario failed to meet its expected outcome during browser or API execution.',
        businessImpact: 'Releasing the feature in its current state risks immediate customer-visible regressions.',
        recommendation: 'Review the captured screenshot and scenario failure trace, resolve the defect, and rerun Beta Feature Testing before release approval.'
      },
      fr: {
        title: 'Échec d’un scénario de test de fonctionnalité Bêta',
        explanation: 'Un scénario pré-lancement Bêta n’a pas satisfait le comportement attendu lors de l’exécution réelle.',
        businessImpact: 'La mise en production en l’état expose les utilisateurs finaux à une régression directe.',
        recommendation: 'Consultez la capture d’écran et la trace d’échec, corrigez l’anomalie et relancez le test Bêta avant validation humaine.'
      },
      de: {
        title: 'Fehlgeschlagenes Beta-Funktionstest-Szenario',
        explanation: 'Ein automatisiertes Vorab-Testszenario hat bei der Browser- oder API-Ausführung das erwartete Ergebnis nicht erreicht.',
        businessImpact: 'Eine Freigabe im aktuellen Zustand birgt das Risiko unmittelbarer Fehler im Produktivbetrieb.',
        recommendation: 'Prüfen Sie Screenshot und Fehlerprotokoll, beheben Sie den Defekt und wiederholen Sie den Beta-Test vor der Freigabe.'
      }
    }
  },
  FUNC_AUTH_SIGNUP_FAILED: {
    code: 'FUNC_AUTH_SIGNUP_FAILED',
    cweId: 'CWE-287',
    owaspCategory: 'A07:2021-Identification and Authentication Failures',
    locales: {
      en: {
        title: 'Account Registration / Sign-Up Flow Failure',
        explanation: 'Automated synthetic account registration encountered a server error, validation blocker, or failed to create an active session.',
        businessImpact: 'New users or customers cannot onboard or create accounts, directly blocking acquisition and revenue.',
        recommendation: 'Inspect registration form field bindings, API validation rules, and server error logs captured in the sign-up screenshot and trace.'
      },
      fr: {
        title: 'Échec du parcours de création de compte / inscription',
        explanation: 'La création automatisée d’un compte synthétique a rencontré une erreur HTTP, un blocage formulaire ou n’a pas abouti à un compte actif.',
        businessImpact: 'Les nouveaux visiteurs ne peuvent pas s’inscrire, ce qui bloque directement l’acquisition d’utilisateurs.',
        recommendation: 'Vérifiez les champs du formulaire d’inscription, les règles de validation API et l’erreur visible sur la capture d’écran associée.'
      },
      de: {
        title: 'Fehler im Registrierungs- / Kontoerstellungsprozess',
        explanation: 'Die automatisierte Registrierung eines synthetischen Testkontos schlug aufgrund eines Server- oder Formularfehlers fehl.',
        businessImpact: 'Neue Nutzer können kein Konto anlegen, was die Neukundengewinnung unmittelbar blockiert.',
        recommendation: 'Prüfen Sie Formularfelder, Backend-Validierung und Fehlerprotokolle anhand des gespeicherten Screenshots.'
      }
    }
  },
  FUNC_AUTH_LOGIN_FAILED: {
    code: 'FUNC_AUTH_LOGIN_FAILED',
    cweId: 'CWE-287',
    owaspCategory: 'A07:2021-Identification and Authentication Failures',
    locales: {
      en: {
        title: 'Authenticated Sign-In Flow Failed with Provided Test Account',
        explanation: 'Submitting the configured test credentials on the login page returned an authentication error, HTTP failure, or remained stuck on the login form.',
        businessImpact: 'Returning users cannot access their workspace, or the provided test credentials/login endpoint are misconfigured.',
        recommendation: 'Verify login endpoint behavior, session cookie/token issuance, and ensure the configured Smart Access test account is valid.'
      },
      fr: {
        title: 'Échec de la connexion au compte avec les identifiants de test',
        explanation: 'La soumission du formulaire de connexion avec le compte de test configuré a renvoyé une erreur ou est restée bloquée sur l’écran d’authentification.',
        businessImpact: 'Les utilisateurs inscrits ne peuvent pas accéder à leur espace connecté, ou l’endpoint d’authentification dysfonctionne.',
        recommendation: 'Vérifiez la route de connexion, l’émission du jeton/cookie de session et la validité du compte de test dans le coffre Smart Access.'
      },
      de: {
        title: 'Anmeldevorgang mit konfiguriertem Testkonto fehlgeschlagen',
        explanation: 'Das Absenden des Login-Formulars lieferte einen Authentifizierungs- oder HTTP-Fehler bzw. verblieb auf der Anmeldeseite.',
        businessImpact: 'Registrierte Benutzer können nicht auf den geschützten Bereich zugreifen.',
        recommendation: 'Prüfen Sie den Login-Endpunkt, die Session-Ausstellung sowie die Gültigkeit der hinterlegten Testzugangsdaten.'
      }
    }
  },
  SEC_INSECURE_AUTH_FORM: {
    code: 'SEC_INSECURE_AUTH_FORM',
    cweId: 'CWE-319',
    owaspCategory: 'A02:2021-Cryptographic Failures',
    locales: {
      en: {
        title: 'Authentication Form Served Over Unencrypted HTTP',
        explanation: 'A login or registration password field is served over cleartext HTTP on a non-local host, exposing credentials in transit.',
        businessImpact: 'User passwords and session tokens can be intercepted on shared or public networks.',
        recommendation: 'Enforce HTTPS across all authentication routes and redirect HTTP requests to HTTPS with HSTS.'
      },
      fr: {
        title: 'Formulaire d’authentification servi en HTTP non chiffré',
        explanation: 'Un champ mot de passe de connexion ou d’inscription est servi en clair via HTTP (hors localhost), exposant les identifiants sur le réseau.',
        businessImpact: 'Les mots de passe et jetons de session peuvent être interceptés par écoute réseau.',
        recommendation: 'Forcez HTTPS sur toutes les pages de connexion/inscription et redirigez HTTP vers HTTPS avec HSTS.'
      },
      de: {
        title: 'Authentifizierungsformular über unverschlüsseltes HTTP ausgeliefert',
        explanation: 'Ein Passwortfeld für Login oder Registrierung wird über unverschlüsseltes HTTP übertragen.',
        businessImpact: 'Passwörter und Sitzungstokens können im Netzwerk mitgelesen werden.',
        recommendation: 'Erzwingen Sie HTTPS auf allen Authentifizierungsseiten inklusive HSTS-Weiterleitung.'
      }
    }
  },
  FUNC_BROKEN_ASSET: {
    code: 'FUNC_BROKEN_ASSET',
    locales: {
      en: {
        title: 'Broken Image or Visual Media Asset Detected on Page',
        explanation: 'One or more <img> elements failed to load their source URL (naturalWidth = 0 or HTTP 404/500), leaving empty or broken placeholders.',
        businessImpact: 'Damages brand credibility, product presentation, and visual trust for customers.',
        recommendation: 'Verify the image URLs listed in the evidence payload and restore missing static assets or CDN paths.'
      },
      fr: {
        title: 'Image ou ressource visuelle cassée détectée sur la page',
        explanation: 'Une ou plusieurs balises <img> n’ont pas réussi à charger leur fichier source (naturalWidth = 0 ou erreur HTTP 404/500).',
        businessImpact: 'Dégrade la crédibilité visuelle du site, la présentation des produits et la confiance des clients.',
        recommendation: 'Vérifiez les URLs d’images signalées dans la preuve technique et restaurez les fichiers manquants.'
      },
      de: {
        title: 'Defektes Bild oder fehlende Mediendatei auf der Seite erkannt',
        explanation: 'Mindestens ein <img>-Element konnte seine Bildquelle nicht laden (naturalWidth = 0 oder HTTP 404/500).',
        businessImpact: 'Beeinträchtigt den professionellen Eindruck und das Vertrauen der Besucher.',
        recommendation: 'Prüfen Sie die im Nachweis genannten Bild-URLs und stellen Sie fehlende Mediendateien wieder her.'
      }
    }
  },
  UI_TEXT_CORRUPTION: {
    code: 'UI_TEXT_CORRUPTION',
    cweId: 'CWE-754',
    locales: {
      en: {
        title: 'Visible UI Text Corruption, Raw Variable, or Missing Translation Key',
        explanation: 'Rendered page content exposes broken runtime values (e.g., NaN, undefined, [object Object], unrendered {{template}} tokens, or raw i18n keys) directly to end users.',
        businessImpact: 'Corrupted prices, totals, labels, or raw translation tokens confuse users, break checkout/reporting confidence, and signal unhandled null/state data.',
        recommendation: 'Add defensive null/number formatting fallbacks (e.g., Number.isFinite(val) ? val : 0) and verify all i18n dictionary keys before rendering.'
      },
      fr: {
        title: 'Texte d’interface corrompu visible (NaN, undefined, [object Object] ou clé i18n brute)',
        explanation: 'Le rendu visuel de la page affiche directement aux utilisateurs des valeurs techniques cassées (ex. NaN, undefined, [object Object], {{variable}} non remplacée ou clé de traduction brute).',
        businessImpact: 'Fausse l’affichage des prix, totaux ou libellés métiers et nuit immédiatement à la confiance de l’utilisateur.',
        recommendation: 'Sécurisez le formatage des valeurs numériques/textuelles avec des valeurs par défaut (ex. Number.isFinite(val) ? val : 0) et vérifiez les clés de traduction signalées.'
      },
      de: {
        title: 'Sichtbarer Darstellungsfehler im UI-Text (NaN, undefined, [object Object] oder i18n-Schlüssel)',
        explanation: 'Auf der gerenderten Oberfläche werden fehlerhafte Laufzeitwerte (NaN, undefined, [object Object], unersetzte {{Template}}-Variablen oder rohe Übersetzungsschlüssel) angezeigt.',
        businessImpact: 'Fehlerhafte Preise, Summen oder Beschriftungen irritieren Nutzer und untergraben das Vertrauen in die Anwendung.',
        recommendation: 'Fügen Sie sichere Fallback-Werte für Zahlen/Strings hinzu und prüfen Sie alle Übersetzungsschlüssel.'
      }
    }
  },
  FUNC_DEAD_INTERACTION: {
    code: 'FUNC_DEAD_INTERACTION',
    cweId: 'CWE-755',
    locales: {
      en: {
        title: 'Unresponsive Action Button or Interactive Control Failure',
        explanation: 'Clicking an interactive button, modal trigger, or filter control triggered a JavaScript/network error or produced zero DOM, modal, or network response.',
        businessImpact: 'Users experience "rage clicks" where primary buttons appear clickable but fail silently.',
        recommendation: 'Inspect the event listener or onClick handler attached to the flagged button selector and ensure proper state updates or error feedback.'
      },
      fr: {
        title: 'Bouton d’action inerte (« Bouton mort ») ou échec au clic interactif',
        explanation: 'Le clic sur un bouton d’action, un déclencheur de modale ou un filtre a provoqué une erreur JavaScript/réseau ou n’a produit aucune réaction de l’interface.',
        businessImpact: 'Crée une frustration majeure (« rage clicks ») lorsque l’utilisateur clique sur une fonction visible qui ne répond pas.',
        recommendation: 'Vérifiez le gestionnaire d’événement (onClick / addEventListener) du bouton signalé et assurez un retour visuel ou l’ouverture attendue.'
      },
      de: {
        title: 'Reaktionsloser Aktions-Button („Dead Button“) oder Klick-Fehler',
        explanation: 'Das Klicken auf eine interaktive Schaltfläche löste einen Laufzeit-/Netzwerkfehler aus oder führte zu keinerlei DOM- oder Dialogreaktion.',
        businessImpact: 'Nutzer klicken vergeblich auf scheinbar aktive Bedienelemente, was Arbeitsabläufe blockiert.',
        recommendation: 'Prüfen Sie den Event-Handler des betroffenen Selektors und stellen Sie eine korrekte Aktion oder Fehlermeldung sicher.'
      }
    }
  },
  SEC_UNPROTECTED_API: {
    code: 'SEC_UNPROTECTED_API',
    cweId: 'CWE-862',
    owaspCategory: 'A01:2021-Broken Access Control',
    locales: {
      en: {
        title: 'Broken Access Control: Private API Endpoint Accessible Without Authentication',
        explanation: 'An internal API endpoint discovered inside the authenticated workspace still returned HTTP 200 OK with data when replayed without any session cookie or Authorization token.',
        businessImpact: 'Unauthorized actors can read private business records, customer lists, or internal state directly via unauthenticated HTTP requests.',
        recommendation: 'Enforce authentication and tenant-scoped authorization middleware on the API route so unauthenticated requests strictly return HTTP 401 or 403.'
      },
      fr: {
        title: 'Faille de Contrôle d’Accès : API interne accessible sans authentification',
        explanation: 'Un endpoint API découvert dans l’espace connecté a répondu HTTP 200 OK avec des données lorsqu’il a été interrogé sans cookie de session ni jeton Authorization.',
        businessImpact: 'Permet à n’importe quel visiteur non connecté de lire directement les données privées de l’application via l’URL de l’API.',
        recommendation: 'Ajoutez un middleware d’authentification et de vérification des droits sur cette route API afin de renvoyer systématiquement HTTP 401 ou 403 sans session valide.'
      },
      de: {
        title: 'Fehlende Zugriffskontrolle: Interner API-Endpunkt ohne Authentifizierung abrufbar',
        explanation: 'Ein im geschützten Bereich entdeckter API-Endpunkt lieferte auch ohne Sitzungs-Cookie oder Authorization-Token weiterhin HTTP 200 OK samt Daten.',
        businessImpact: 'Unbefugte Dritte können geschützte Geschäfts- oder Kundendaten direkt ohne Anmeldung abrufen.',
        recommendation: 'Schützen Sie den API-Endpunkt durch strikte Authentifizierungs- und Autorisierungs-Middleware (HTTP 401/403 bei fehlender Sitzung).'
      }
    }
  },
  API_SENSITIVE_DATA_LEAK: {
    code: 'API_SENSITIVE_DATA_LEAK',
    cweId: 'CWE-200',
    owaspCategory: 'A01:2021-Broken Access Control',
    locales: {
      en: {
        title: 'Sensitive Credential Hash or Secret Field Exposed in JSON API Payload',
        explanation: 'An API JSON response included sensitive internal fields such as password hashes, salts, private keys, or secret tokens.',
        businessImpact: 'Exposes credential hashes to offline cracking and leaks sensitive backend tokens to client browsers.',
        recommendation: 'Use explicit DTO/serializer allowlists to strip password_hash, salt, and secret fields before serializing JSON responses.'
      },
      fr: {
        title: 'Fuite de champs sensibles (hash de mot de passe ou secret) dans une réponse JSON API',
        explanation: 'Une réponse JSON d’API contient des champs internes sensibles tels que password_hash, salt, clé privée ou jeton secret.',
        businessImpact: 'Expose les empreintes de mots de passe ou secrets serveur dans le navigateur des utilisateurs.',
        recommendation: 'Filtrez explicitement les champs sensibles (DTO / SELECT ciblé) avant de renvoyer les objets JSON au client.'
      },
      de: {
        title: 'Sensible Felder (Passwort-Hash oder Secret) in JSON-API-Antwort offengelegt',
        explanation: 'Eine JSON-Antwort enthält vertrauliche interne Felder wie password_hash, salt oder geheime Schlüssel.',
        businessImpact: 'Legt Passwort-Hashes oder interne Geheimnisse gegenüber dem Client-Browser offen.',
        recommendation: 'Entfernen Sie sensible Datenbankfelder vor der JSON-Serialisierung über explizite DTO-Filter.'
      }
    }
  },
  SEC_SENSITIVE_FILE_EXPOSURE: {
    code: 'SEC_SENSITIVE_FILE_EXPOSURE',
    cweId: 'CWE-538',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Critical Server File or Repository Metadata Publicly Exposed (.env / .git)',
        explanation: 'A sensitive configuration or repository file (such as /.env or /.git/HEAD) responded with HTTP 200 OK and verified plaintext environment secrets or Git metadata.',
        businessImpact: 'Allows attackers to download database credentials, API keys, or reconstruct the entire proprietary source repository.',
        recommendation: 'Block access to all dot-files (.*, /.env, /.git/*) at the web server / reverse-proxy layer and rotate any exposed credentials immediately.'
      },
      fr: {
        title: 'Exposition publique critique de fichier serveur ou dépôt (.env / .git)',
        explanation: 'Un fichier système critique (tel que /.env ou /.git/HEAD) est publiquement téléchargeable en HTTP 200 OK avec de vraies variables d’environnement ou métadonnées Git.',
        businessImpact: 'Permet à un attaquant de récupérer immédiatement les mots de passe de base de données, clés API ou le code source complet.',
        recommendation: 'Bloquez immédiatement l’accès à tous les fichiers cachés (.*, /.env, /.git/*) dans votre serveur web / proxy et révoquez toutes les clés exposées.'
      },
      de: {
        title: 'Kritische Server- oder Repository-Datei öffentlich zugänglich (.env / .git)',
        explanation: 'Eine sensible Konfigurations- oder Git-Datei (z. B. /.env oder /.git/HEAD) ist öffentlich per HTTP 200 OK abrufbar.',
        businessImpact: 'Ermöglicht Angreifern den direkten Zugriff auf Datenbankzugänge, API-Schlüssel oder den gesamten Quellcode.',
        recommendation: 'Sperren Sie den Zugriff auf versteckte Punkt-Dateien (.*, /.env, /.git/*) im Webserver und rotieren Sie alle betroffenen Schlüssel.'
      }
    }
  },
  SEC_BUNDLE_SECRET_OR_SOURCEMAP: {
    code: 'SEC_BUNDLE_SECRET_OR_SOURCEMAP',
    cweId: 'CWE-540',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Secret Key or Production SourceMap (.js.map) Exposed in Client JavaScript Bundle',
        explanation: 'Inspection of compiled client-side JavaScript bundles revealed either a hardcoded secret key/token or a publicly downloadable .js.map production SourceMap.',
        businessImpact: 'Anyone inspecting browser network traffic can extract embedded API keys or reconstruct original unminified TypeScript/JavaScript source code.',
        recommendation: 'Disable production SourceMap generation (productionBrowserSourceMaps: false) and move all private API keys to server-side environment variables.'
      },
      fr: {
        title: 'Clé secrète ou SourceMap de production (.js.map) exposée dans un bundle JavaScript client',
        explanation: 'L’inspection des fichiers JavaScript téléchargés par le navigateur a révélé soit une clé secrète compilée côté client, soit un fichier .js.map permettant de reconstruire le code source original.',
        businessImpact: 'Tout visiteur ouvrant les outils de développement peut extraire vos clés privées ou télécharger votre code source TypeScript/JS non minifié.',
        recommendation: 'Désactivez les SourceMaps en production et déplacez toutes les clés secrètes uniquement côté serveur.'
      },
      de: {
        title: 'Geheimer Schlüssel oder Produktions-SourceMap (.js.map) im Client-JS-Bundle offengelegt',
        explanation: 'Die Analyse der geladenen JavaScript-Bundles ergab entweder eingebettete Geheimschlüssel oder öffentlich abrufbare .js.map-Quelldateien.',
        businessImpact: 'Angreifer können API-Schlüssel auslesen oder den unminifizierten Original-Quellcode vollständig rekonstruieren.',
        recommendation: 'Deaktivieren Sie SourceMaps in der Produktion und verlagern Sie geheime Schlüssel ausschließlich auf das Server-Backend.'
      }
    }
  },
  SEC_WEAK_CSP_POLICY: {
    code: 'SEC_WEAK_CSP_POLICY',
    cweId: 'CWE-693',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Permissive Content-Security-Policy Allowing unsafe-inline or unsafe-eval',
        explanation: 'A Content-Security-Policy header is present, but its script directives permit "unsafe-inline", "unsafe-eval", or wildcard "*" origins without cryptographic nonces.',
        businessImpact: 'Weakens XSS mitigation: if an injection flaw occurs, inline or dynamically evaluated attacker scripts can still execute.',
        recommendation: 'Remove "unsafe-inline" and "unsafe-eval" from script-src/default-src and adopt per-request CSP nonces or strict hashes.'
      },
      fr: {
        title: 'Politique Content-Security-Policy (CSP) permissive autorisant unsafe-inline ou unsafe-eval',
        explanation: 'Un en-tête Content-Security-Policy est présent, mais il autorise "unsafe-inline", "unsafe-eval" ou le joker "*" sur les scripts sans nonce cryptographique.',
        businessImpact: 'Réduit fortement la protection contre les attaques XSS : un script malveillant injecté pourra tout de même s’exécuter.',
        recommendation: 'Retirez "unsafe-inline" et "unsafe-eval" de script-src/default-src et utilisez des nonces cryptographiques ou des hashs SHA-256.'
      },
      de: {
        title: 'Schwache Content-Security-Policy (CSP) erlaubt unsafe-inline oder unsafe-eval',
        explanation: 'Ein Content-Security-Policy-Header ist vorhanden, erlaubt jedoch „unsafe-inline“, „unsafe-eval“ oder Wildcards („*“) für Skripte.',
        businessImpact: 'Schwächt den Schutz vor Cross-Site-Scripting (XSS) erheblich.',
        recommendation: 'Entfernen Sie „unsafe-inline“ und „unsafe-eval“ aus script-src und setzen Sie kryptografische Nonces oder Hashes ein.'
      }
    }
  },
  SEC_INSECURE_STORAGE_TOKEN: {
    code: 'SEC_INSECURE_STORAGE_TOKEN',
    cweId: 'CWE-922',
    owaspCategory: 'A07:2021-Identification and Authentication Failures',
    locales: {
      en: {
        title: 'Sensitive Session JWT or Credential Stored in Browser localStorage Without Strict CSP',
        explanation: 'Post-authentication inspection found a bearer token or JWT stored in window.localStorage/sessionStorage on an origin lacking a strict Content-Security-Policy.',
        businessImpact: 'Any third-party script compromise or DOM XSS can read localStorage and exfiltrate active user session tokens.',
        recommendation: 'Store session tokens in HttpOnly, Secure, SameSite cookies instead of localStorage, and enforce a strict CSP.'
      },
      fr: {
        title: 'Jeton de session JWT ou secret stocké dans localStorage sans protection CSP stricte',
        explanation: 'Après connexion, un jeton d’authentification (JWT / token) est stocké en clair dans window.localStorage ou sessionStorage alors que la page n’a pas de CSP stricte.',
        businessImpact: 'En cas de faille XSS ou de script tiers compromis, le jeton de session de l’utilisateur peut être volé instantanément en JavaScript.',
        recommendation: 'Stockez les jetons de session dans des cookies HttpOnly, Secure et SameSite plutôt que dans localStorage.'
      },
      de: {
        title: 'Sitzungs-JWT oder Token ohne strikte CSP im Browser-localStorage gespeichert',
        explanation: 'Nach der Anmeldung wurde ein Authentifizierungs-Token im localStorage/sessionStorage auf einer Seite ohne strikte CSP gefunden.',
        businessImpact: 'Bei XSS oder kompromittierten Drittanbieter-Skripten können Sitzungstokens direkt per JavaScript entwendet werden.',
        recommendation: 'Speichern Sie Sitzungstokens in HttpOnly-, Secure- und SameSite-Cookies statt im localStorage.'
      }
    }
  },
  CODE_WEAK_CRYPTO_OR_AUTH: {
    code: 'CODE_WEAK_CRYPTO_OR_AUTH',
    cweId: 'CWE-327',
    owaspCategory: 'A02:2021-Cryptographic Failures',
    locales: {
      en: {
        title: 'Weak Cryptographic Algorithm (MD5/SHA1/Math.random) or Unverified JWT Decode',
        explanation: 'Source analysis detected broken cryptographic primitives (MD5/SHA1 hashing, Math.random() for security tokens/OTPs, or jwt.decode() without signature verification).',
        businessImpact: 'Enables token prediction, forged JWT authentication bypass, or rapid offline hash collision attacks.',
        recommendation: 'Use crypto.scrypt / Argon2id for passwords, crypto.randomBytes() for tokens, and jwt.verify() with a strong secret.'
      },
      fr: {
        title: 'Cryptographie faible (MD5/SHA1/Math.random) ou décodage JWT sans vérification de signature',
        explanation: 'L’analyse du code source a détecté l’usage d’algorithmes cryptographiques obsolètes (MD5/SHA1, Math.random() pour un code/token, ou jwt.decode() au lieu de jwt.verify()).',
        businessImpact: 'Permet de prédire les jetons de sécurité, de falsifier des sessions JWT ou de casser rapidement les empreintes.',
        recommendation: 'Utilisez crypto.scrypt / Argon2id pour les mots de passe, crypto.randomBytes() pour les jetons et jwt.verify() pour valider les signatures.'
      },
      de: {
        title: 'Schwache Kryptografie (MD5/SHA1/Math.random) oder ungeprüftes JWT-Decoding',
        explanation: 'Die Quellcodeanalyse erkannte unsichere kryptografische Funktionen (MD5/SHA1, Math.random() für Sicherheitstokens oder jwt.decode() ohne Signaturprüfung).',
        businessImpact: 'Ermöglicht die Vorhersage von Tokens, das Fälschen von JWTs oder schnelle Hash-Kollisionen.',
        recommendation: 'Nutzen Sie crypto.scrypt / Argon2id für Passwörter, crypto.randomBytes() für Tokens und jwt.verify() für JWT-Signaturen.'
      }
    }
  },
  CODE_SILENT_ERROR_SWALLOW: {
    code: 'CODE_SILENT_ERROR_SWALLOW',
    cweId: 'CWE-390',
    owaspCategory: 'A09:2021-Security Logging and Monitoring Failures',
    locales: {
      en: {
        title: 'Silent Empty Catch Block Swallowing Runtime or Security Exceptions',
        explanation: 'Source code contains empty catch blocks (catch (err) {}) that silently discard exceptions without logging, recovery, or error propagation.',
        businessImpact: 'Hides critical production failures, database errors, and security intrusion attempts from engineering teams.',
        recommendation: 'Log caught exceptions with structured context or propagate them to a centralized error handler.'
      },
      fr: {
        title: 'Bloc catch vide avalant silencieusement les erreurs et exceptions critiques',
        explanation: 'Le code source contient des blocs catch vides (catch (err) {}) qui ignorent les exceptions sans journalisation ni traitement.',
        businessImpact: 'Masque les pannes en production, les corruptions de données et les tentatives d’intrusion.',
        recommendation: 'Journalisez systématiquement les erreurs capturées ou remontez-les vers un gestionnaire d’erreurs explicite.'
      },
      de: {
        title: 'Leerer Catch-Block verschluckt Laufzeit- oder Sicherheitsausnahmen lautlos',
        explanation: 'Der Quellcode enthält leere catch-Blöcke (catch (err) {}), die Ausnahmen ohne Protokollierung oder Behandlung verwerfen.',
        businessImpact: 'Verbirgt kritische Produktionsfehler und Sicherheitsvorfälle vor dem Entwicklerteam.',
        recommendation: 'Protokollieren Sie abgefangene Ausnahmen strukturiert oder leiten Sie diese gezielt weiter.'
      }
    }
  },
  SEC_MISSING_SPF: {
    code: 'SEC_MISSING_SPF',
    cweId: 'CWE-345',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Missing SPF (Sender Policy Framework) DNS Record',
        explanation: 'The target domain lacks a TXT SPF record (v=spf1). Any mail server on the internet can spoof emails purporting to originate from this domain.',
        businessImpact: 'High risk of phishing, CEO fraud, brand impersonation, and legitimate emails ending up in spam folders.',
        recommendation: 'Publish a TXT record on the apex domain with authorized mail exchangers (e.g. "v=spf1 include:_spf.hostinger.com ~all").'
      },
      fr: {
        title: 'Enregistrement DNS SPF (Sender Policy Framework) absent',
        explanation: 'Le nom de domaine ne possède aucun enregistrement TXT SPF (v=spf1). N’importe quel serveur tiers peut usurper vos adresses e-mail pour envoyer des spams ou du phishing.',
        businessImpact: 'Risque critique d’usurpation d’identité, dégradation de la réputation du domaine et rejet des e-mails légitimes par Gmail/Outlook.',
        recommendation: 'Ajoutez un enregistrement DNS TXT à la racine du domaine autorisant vos serveurs d’envoi (ex. « v=spf1 include:_spf.hostinger.com ~all »).'
      },
      de: {
        title: 'Fehlender SPF (Sender Policy Framework) DNS-Eintrag',
        explanation: 'Für die Domain ist kein TXT-SPF-Eintrag (v=spf1) hinterlegt. Dritte können E-Mails im Namen Ihrer Domain fälschen.',
        businessImpact: 'Hohes Risiko für Phishing, Markenmissbrauch und schlechte E-Mail-Zustellbarkeit.',
        recommendation: 'Hinterlegen Sie einen TXT-Eintrag mit autorisierten Mailservern (z. B. „v=spf1 include:_spf.hostinger.com ~all“).'
      }
    }
  },
  SEC_MISSING_DMARC: {
    code: 'SEC_MISSING_DMARC',
    cweId: 'CWE-345',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Missing DMARC DNS Email Anti-Spoofing Policy',
        explanation: 'No DMARC TXT record found at _dmarc.<domain>. Mail providers cannot authenticate or enforce quarantine/reject policies on forged emails.',
        businessImpact: 'Major email providers (Google, Yahoo, Microsoft) increasingly reject or flag domain emails as spam without DMARC enforcement.',
        recommendation: 'Publish a TXT record at _dmarc.<domain> with policy "v=DMARC1; p=quarantine; rua=mailto:dmarc@<domain>".'
      },
      fr: {
        title: 'Politique anti-usurpation d’e-mails DMARC absente',
        explanation: 'Aucun enregistrement TXT DMARC n’est publié sur _dmarc.<domaine>. Les fournisseurs de messagerie ne peuvent pas bloquer ni isoler les faux e-mails.',
        businessImpact: 'Depuis 2024, Google, Yahoo et Microsoft déclassent ou bloquent les domaines sans politique DMARC conforme.',
        recommendation: 'Créez un enregistrement DNS TXT sous le sous-domaine _dmarc avec la valeur « v=DMARC1; p=quarantine; rua=mailto:dmarc-reports@<domaine> ».'
      },
      de: {
        title: 'Fehlende DMARC-E-Mail-Schutzrichtlinie im DNS',
        explanation: 'Kein DMARC-TXT-Eintrag unter _dmarc.<domain> hinterlegt. Mailserver können gefälschte E-Mails nicht automatisch blockieren.',
        businessImpact: 'Gmail und Yahoo lehnen E-Mails von Domains ohne DMARC zunehmend ab oder stufen sie als Spam ein.',
        recommendation: 'Veröffentlichen Sie einen TXT-Eintrag unter _dmarc.<domain> mit „v=DMARC1; p=quarantine; rua=mailto:...“.'
      }
    }
  },
  SEC_SSL_EXPIRING_SOON: {
    code: 'SEC_SSL_EXPIRING_SOON',
    cweId: 'CWE-298',
    owaspCategory: 'A02:2021-Cryptographic Failures',
    locales: {
      en: {
        title: 'TLS/SSL Certificate Expiring Soon',
        explanation: 'The SSL/TLS certificate securing this domain will expire in less than 25 days. Automated renewal or manual reissue is urgently required.',
        businessImpact: 'Expired certificates trigger loud browser security warnings (NET::ERR_CERT_DATE_INVALID) that block visitors and destroy customer trust.',
        recommendation: 'Verify Let\'s Encrypt / Certbot automated cron or renew and install the updated SSL certificate before expiration.'
      },
      fr: {
        title: 'Certificat SSL/TLS arrivant prochainement à expiration',
        explanation: 'Le certificat de chiffrement SSL/TLS du domaine expire dans moins de 25 jours. Le renouvellement automatique ou manuel doit être effectué sans délai.',
        businessImpact: 'Un certificat expiré affiche un écran d’alerte bloquant de sécurité rouge dans tous les navigateurs, coupant immédiatement l’accès aux utilisateurs.',
        recommendation: 'Vérifiez le renouvellement automatique (Certbot / Let\'s Encrypt / ACME) ou réémettez le certificat SSL.'
      },
      de: {
        title: 'SSL/TLS-Zertifikat läuft in Kürze ab',
        explanation: 'Das SSL/TLS-Zertifikat der Domain läuft in weniger als 25 Tagen ab.',
        businessImpact: 'Abgelaufene Zertifikate führen zu Browser-Warnmeldungen und blockieren Besucher.',
        recommendation: 'Erneuern Sie das SSL-Zertifikat über Certbot/Let\'s Encrypt vor dem Ablaufdatum.'
      }
    }
  },
  SEC_SSL_INVALID: {
    code: 'SEC_SSL_INVALID',
    cweId: 'CWE-295',
    owaspCategory: 'A02:2021-Cryptographic Failures',
    locales: {
      en: {
        title: 'Invalid, Untrusted, or Expired SSL/TLS Certificate',
        explanation: 'The TLS handshake failed or the certificate is expired, self-signed, or issued for a mismatched domain name.',
        businessImpact: 'Immediate user lockout and loss of confidentiality for credentials, payments, and data.',
        recommendation: 'Install a valid TLS certificate issued by a trusted Public CA matching the requested domain hostname.'
      },
      fr: {
        title: 'Certificat SSL/TLS invalide, expiré ou non approuvé',
        explanation: 'Le certificat de sécurité est expiré, auto-signé ou ne correspond pas au nom de domaine interrogé.',
        businessImpact: 'Blocage total des visiteurs par les navigateurs modernes et rupture de la confidentialité des données.',
        recommendation: 'Déployez un certificat TLS valide émis par une autorité de certification reconnue (Let\'s Encrypt, DigiCert).'
      },
      de: {
        title: 'Ungültiges oder abgelaufenes SSL/TLS-Zertifikat',
        explanation: 'Das TLS-Zertifikat ist ungültig, abgelaufen oder selbstsigniert.',
        businessImpact: 'Blockiert Benutzer im Browser und gefährdet die Verschlüsselung.',
        recommendation: 'Installieren Sie ein gültiges Zertifikat einer anerkannten Zertifizierungsstelle.'
      }
    }
  },
  LEGAL_MISSING_TERMS: {
    code: 'LEGAL_MISSING_TERMS',
    cweId: 'CWE-1059',
    owaspCategory: 'A05:2021-Security Misconfiguration',
    locales: {
      en: {
        title: 'Missing Mandatory Terms of Service (CGU/CGV) or Legal Notices',
        explanation: 'The audited platform lacks visible links to Terms of Service (CGU/CGV) or legal identification notices required by consumer and ecommerce regulations.',
        businessImpact: 'Legal non-compliance, regulatory exposure (DGCCRF / EU Consumer Rights), and inability to enforce platform rules against abusive users.',
        recommendation: 'Add accessible links in the page footer pointing to comprehensive Terms of Use (CGU) and Legal Notices.'
      },
      fr: {
        title: 'Conditions Générales (CGU/CGV) ou Mentions Légales manquantes',
        explanation: 'La plateforme ne dispose pas de liens visibles vers des Conditions Générales d’Utilisation (CGU/CGV) ou des Mentions Légales complètes.',
        businessImpact: 'Non-conformité réglementaire (loi pour la confiance dans l’économie numérique LCEN), risque d’amendes et impossibilité d’opposer des règles aux utilisateurs.',
        recommendation: 'Intégrez dans le pied de page des liens vers les CGU/CGV et des mentions légales précisant l’éditeur et l’hébergeur.'
      },
      de: {
        title: 'Fehlende AGB (Nutzungsbedingungen) oder Impressum',
        explanation: 'Es wurden keine sichtbaren Links zu Allgemeinen Geschäftsbedingungen (AGB) oder einem rechtssicheren Impressum gefunden.',
        businessImpact: 'Rechtliches Abmahnrisiko und mangelnde Rechtsverbindlichkeit gegenüber Nutzern.',
        recommendation: 'Fügen Sie im Footer Links zu den AGB und einem vollständigen Impressum hinzu.'
      }
    }
  },
  PRIVACY_PRECONSENT_COOKIES: {
    code: 'PRIVACY_PRECONSENT_COOKIES',
    cweId: 'CWE-359',
    owaspCategory: 'A01:2021-Broken Access Control',
    locales: {
      en: {
        title: 'Tracking or Non-Essential Cookies Placed Before User Consent',
        explanation: 'Non-essential cookies or analytics trackers were deposited on the client browser before the user accepted cookie preferences.',
        businessImpact: 'Violation of GDPR (Art. 6/7) and ePrivacy Directive, exposing the organization to CNIL/DPC regulatory fines up to €20M or 4% of global turnover.',
        recommendation: 'Block all non-strictly necessary cookies and third-party trackers until explicit user opt-in is registered.'
      },
      fr: {
        title: 'Cookies déposés avant le recueil du consentement (RGPD / CNIL)',
        explanation: 'Des cookies non strictement nécessaires ou traceurs ont été déposés sur le terminal de l’utilisateur avant toute action sur la bannière de consentement.',
        businessImpact: 'Non-conformité directe avec la directive ePrivacy et le RGPD, passible de sanctions CNIL/européennes.',
        recommendation: 'Conditionnez l’activation des scripts tiers et traceurs à l’accord préalable et explicite de l’utilisateur.'
      },
      de: {
        title: 'Cookies vor Nutzereinwilligung gesetzt (DSGVO / ePrivacy)',
        explanation: 'Nicht notwendige Cookies wurden vor der expliziten Einwilligung des Nutzers im Browser gespeichert.',
        businessImpact: 'Verstoß gegen DSGVO und ePrivacy mit erheblichem Bußgeldrisiko.',
        recommendation: 'Blockieren Sie Tracking-Cookies, bis der Nutzer über das Consent-Banner zustimmt.'
      }
    }
  }
};

export function getLocalizedFindingCopy(
  canonicalCode: string,
  locale: SupportedLocale,
  contextNote?: string
): LocalizedFindingCopy {
  const entry = FINDING_TEMPLATES[canonicalCode];
  if (!entry) {
    return {
      title: contextNote ? `${canonicalCode}: ${contextNote}` : canonicalCode,
      explanation: contextNote || 'Technical issue identified during automated inspection.',
      businessImpact: 'May impact security, reliability, or user experience.',
      recommendation: 'Inspect the canonical evidence and remediate the affected component.'
    };
  }
  const base = entry.locales[locale] || entry.locales.en;
  return {
    title: contextNote ? `${base.title} — ${contextNote}` : base.title,
    explanation: base.explanation,
    businessImpact: base.businessImpact,
    recommendation: base.recommendation
  };
}
