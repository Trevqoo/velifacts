export type SupportedLocale = 'en' | 'fr' | 'de';
export type ThemeMode = 'light' | 'dark';

export type PlanTier = 'free' | 'starter' | 'pro' | 'business' | 'enterprise';
export type MemberRole = 'owner' | 'admin' | 'auditor' | 'developer' | 'viewer';

export type ProjectConnectionType =
  | 'url'
  | 'github'
  | 'zip'
  | 'openapi'
  | 'mobile'
  | 'cli'
  | 'infrastructure';

export type EnvironmentType = 'sandbox' | 'staging' | 'production' | 'local';

export type AccessMethod =
  | 'public_url'
  | 'test_account'
  | 'multi_role_accounts'
  | 'sandbox_env'
  | 'staging_env'
  | 'authorized_production'
  | 'api_token'
  | 'git_token'
  | 'private_agent';

export type AuditMode =
  | 'complete_intelligent'
  | 'specialized'
  | 'beta_feature'
  | 'scheduled'
  | 'cli';

export type AuditModuleId =
  | 'security'
  | 'functionality'
  | 'performance'
  | 'mobile'
  | 'ux_design'
  | 'code_architecture'
  | 'api_data'
  | 'accessibility_seo'
  | 'reliability_infra';

export type BetaTestMode = 'quick_smoke' | 'beta_quick' | 'beta_deep';

export type AuditPillarId =
  | 'functionality_journeys'
  | 'security_protection'
  | 'performance_quality';

export interface PillarScores {
  functionalityJourneys: number;
  securityProtection: number;
  performanceQuality: number;
}

export type AuthExplorationMode =
  | 'none'
  | 'login_existing'
  | 'register_synthetic'
  | 'register_and_login';

export interface AuthExplorationConfig {
  mode: AuthExplorationMode;
  loginUrlHint?: string;
  signupUrlHint?: string;
}

export interface CrawledPageRecord {
  url: string;
  title: string;
  httpStatus: number;
  loadMs: number;
  authenticated: boolean;
  jsErrorsCount: number;
  formsCount: number;
  buttonsCount: number;
  brokenImagesCount?: number;
  apiCallsCount?: number;
  uiInteractionsTested?: number;
  uiTextAnomaliesCount?: number;
  deadButtonsCount?: number;
  mobileOverflowPx?: number;
  screenshotArtifactId?: string;
}

export interface LiveTelemetryCounters {
  pagesExplored: number;
  checksExecuted: number;
  interactionsTested: number;
  apiCallsObserved: number;
  screenshotsCaptured: number;
  findingsDetected: number;
}

export interface LiveTelemetryEvent {
  id: string;
  timestamp: string;
  phase: string;
  agentKey: AgentKey;
  level: 'info' | 'action' | 'success' | 'warning';
  progressPercent: number;
  targetUrl?: string;
  screenshotArtifactId?: string;
  message: Record<SupportedLocale, string>;
  counters: LiveTelemetryCounters;
}

export interface ExecutedCheckItem {
  id: string;
  pillar: AuditPillarId;
  category: string;
  status: 'passed' | 'failed' | 'boundary';
  title: Record<SupportedLocale, string>;
  detail: Record<SupportedLocale, string>;
  proof?: string;
}

export interface AuthStepOutcome {
  attempted: boolean;
  status:
    | 'not_requested'
    | 'succeeded'
    | 'failed'
    | 'blocked_by_barrier'
    | 'skipped_safe_mode'
    | 'form_not_found';
  targetUrl?: string;
  finalUrl?: string;
  syntheticIdentityUsed?: string;
  wizardStepsCompleted?: number;
  barrierDetected?: string;
  details: Record<SupportedLocale, string>;
  screenshotArtifactId?: string;
}

export interface ApplicationIntelligenceProfile {
  categoryKey:
    | 'saas_workspace'
    | 'ecommerce_store'
    | 'booking_hospitality_pos'
    | 'fintech_billing'
    | 'developer_api_portal'
    | 'content_media'
    | 'corporate_marketing'
    | 'source_code_repository';
  categoryLabel: Record<SupportedLocale, string>;
  purposeSummary: Record<SupportedLocale, string>;
  detectedCapabilities: Record<SupportedLocale, string[]>;
  detectedAuthFlows: {
    hasLoginFlow: boolean;
    loginUrl?: string;
    hasSignupFlow: boolean;
    signupUrl?: string;
    hasPasswordReset?: boolean;
    hasCaptchaOrOtp?: boolean;
  };
  signupExecution: AuthStepOutcome;
  loginExecution: AuthStepOutcome;
  crawledPages: CrawledPageRecord[];
  interactiveStats: {
    totalPagesVisited: number;
    authenticatedPagesVisited: number;
    formsDiscovered: number;
    buttonsDiscovered: number;
    internalLinksChecked: number;
    apiEndpointsObserved?: number;
    uiInteractionsTested?: number;
    brokenImagesFound?: number;
    uiTextAnomaliesFound?: number;
    deadButtonsFound?: number;
    authApisVerified?: number;
    mobileInnerPagesChecked?: number;
    jsBundlesInspected?: number;
    sensitivePathsProbed?: number;
    securityPostureGrade?: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  };
}

export type AuditJobStatus =
  | 'awaiting_access'
  | 'queued'
  | 'preparing'
  | 'running'
  | 'verifying'
  | 'generating_report'
  | 'completed'
  | 'partially_completed'
  | 'failed'
  | 'cancelled';

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type VerificationStatus = 'confirmed' | 'suspected';
export type FixStatus = 'none' | 'suggested' | 'verified';

export type AgentKey =
  | 'supervisor'
  | 'project_discovery'
  | 'security'
  | 'code_analysis'
  | 'functional_testing'
  | 'performance'
  | 'mobile_compatibility'
  | 'ux_accessibility'
  | 'api_data'
  | 'infrastructure'
  | 'regression_testing'
  | 'finding_verification'
  | 'fix_recommendation'
  | 'report_generation';

export interface BetaFeatureConfig {
  featureName: string;
  featureDescription: string;
  expectedBehavior: string;
  targetPathOrEndpoint?: string;
  betaMode: BetaTestMode;
  proposedScenarios: BetaScenario[];
}

export interface BetaScenario {
  id: string;
  category:
    | 'smoke'
    | 'happy_path'
    | 'negative'
    | 'edge_case'
    | 'role_based'
    | 'regression'
    | 'mobile'
    | 'cross_browser'
    | 'api'
    | 'performance';
  title: string;
  expectedOutcome: string;
  status?: 'passed' | 'failed' | 'blocked' | 'untested';
  details?: string;
  durationMs?: number;
}

export interface BetaReadinessSummary {
  featureName: string;
  betaMode: BetaTestMode;
  executedCount: number;
  passedCount: number;
  failedCount: number;
  blockedCount: number;
  untestedCount: number;
  criticalIssuesCount: number;
  scenarios: BetaScenario[];
  advisoryDecision: 'ready_for_release' | 'conditional_release_review' | 'hold_release';
  humanApprovalRequired: true;
  rationale: Record<SupportedLocale, string>;
}

export interface CanonicalEvidence {
  url?: string;
  httpStatus?: number;
  responseHeaders?: Record<string, string>;
  selector?: string;
  snippet?: string;
  consoleErrors?: string[];
  networkFailures?: string[];
  metrics?: Record<string, number | string>;
  screenshotArtifactId?: string;
  rawLog?: string;
  osvAdvisoryId?: string;
  packageName?: string;
  installedVersion?: string;
  fixedVersion?: string;
}

export interface LocalizedFindingCopy {
  title: string;
  explanation: string;
  businessImpact: string;
  recommendation: string;
}

export interface PlanEntitlements {
  tier: PlanTier;
  name: Record<SupportedLocale, string>;
  monthlyPriceLabel: Record<SupportedLocale, string>;
  maxProjects: number;
  maxAuditsPerMonth: number;
  maxConcurrentJobs: number;
  maxTeamMembers: number;
  maxStorageMb: number;
  defaultSpendingCapUsd: number;
  features: string[];
}

export interface RegressionComparisonResult {
  baselineAuditId: string;
  comparedAuditId: string;
  newFindingsCount: number;
  resolvedFindingsCount: number;
  persistentFindingsCount: number;
  reopenedOrRegressedCount: number;
  scoreDelta: number;
  coverageDeltaPercent: number;
  loadTimeDeltaMs: number | null;
  newFingerprints: string[];
  resolvedFingerprints: string[];
}
