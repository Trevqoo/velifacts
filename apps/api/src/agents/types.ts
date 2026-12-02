import type {
  AgentKey,
  ApplicationIntelligenceProfile,
  AuditMode,
  AuditModuleId,
  AuthExplorationConfig,
  BetaFeatureConfig,
  BetaScenario,
  CanonicalEvidence,
  EnvironmentType,
  ExecutedCheckItem,
  FindingSeverity,
  FixStatus,
  LiveTelemetryCounters,
  LiveTelemetryEvent,
  PillarScores,
  SupportedLocale,
  VerificationStatus
} from '@aua/shared';
import type { InspectedSourceFile } from '../security/zip-guard';

export interface DecryptedCredentialItem {
  id: string;
  accessMethod: string;
  roleName: string;
  payload: Record<string, string>;
}

export interface CandidateFinding {
  canonicalCode: string;
  module: AuditModuleId;
  agentKey: AgentKey;
  severity: FindingSeverity;
  verificationStatus: VerificationStatus;
  confidenceScore: number;
  affectedTarget: string;
  contextNote?: string;
  filePath?: string;
  lineNumber?: number;
  evidence: CanonicalEvidence;
  reproductionSteps: string[];
  verificationNotes?: string;
  patchDiff?: string;
  fixStatus?: FixStatus;
}

export interface AgentRunRecord {
  agentKey: AgentKey;
  agentName: string;
  status: 'completed' | 'skipped' | 'failed' | 'timed_out';
  permissions: string[];
  metrics: Record<string, any>;
  summary: string;
  errorText?: string;
  durationMs: number;
}

export interface ObservedApiCall {
  method: string;
  url: string;
  status: number;
  contentType: string;
  bodySample?: string;
  authenticatedContext?: boolean;
}

export interface DiscoverySnapshot {
  initialHttpStatus?: number;
  finalUrl?: string;
  responseHeaders: Record<string, string>;
  setCookies: string[];
  htmlBody?: string;
  detectedStack: string[];
  discoveredLinks: string[];
  discoveredFormsCount: number;
  robotsTxtFound?: boolean;
  securityTxtFound?: boolean;
  sitemapUrlsFound?: number;
  jsBundlesInspected?: number;
  sensitivePathsProbed?: number;
  observedApiCalls: ObservedApiCall[];
  sourceFiles: InspectedSourceFile[];
}

export interface BrowserTelemetry {
  ttfbMs: number;
  fcpMs: number;
  domContentLoadedMs: number;
  loadEventMs: number;
  resourceCount: number;
  transferBytes: number;
  desktopScreenshotArtifactId?: string;
  mobileScreenshotArtifactId?: string;
  axeViolationsCount?: number;
  axePassesCount?: number;
  mobileOverflowPx?: number;
  brokenLinksCount?: number;
  brokenImagesCount?: number;
  executedBetaScenarios: BetaScenario[];
}

export interface AuditRuntimeContext {
  auditId: string;
  tenantId: string;
  projectId: string;
  projectName: string;
  connectionType: string;
  targetUrl?: string | null;
  repoUrl?: string | null;
  repoBranch?: string | null;
  openapiSpecJson?: string | null;
  archiveStoragePath?: string | null;
  environmentType: EnvironmentType;
  mode: AuditMode;
  safeNonDestructive: boolean;
  activeModules: Set<AuditModuleId>;
  credentials: DecryptedCredentialItem[];
  authExploration?: AuthExplorationConfig | null;
  betaConfig?: BetaFeatureConfig | null;
  baselineAuditId?: string | null;
  spendingRemainingUsd: number;
  discovery: DiscoverySnapshot;
  browserTelemetry?: BrowserTelemetry;
  applicationProfile?: ApplicationIntelligenceProfile;
  pillarScores?: PillarScores;
  executedChecks: ExecutedCheckItem[];
  liveCounters: LiveTelemetryCounters;
  liveEvents: LiveTelemetryEvent[];
  emitLive: (event: {
    agentKey: AgentKey;
    level?: 'info' | 'action' | 'success' | 'warning';
    phase?: string;
    progressPercent?: number;
    targetUrl?: string;
    screenshotArtifactId?: string;
    message: Record<SupportedLocale, string>;
  }) => void;
  candidates: CandidateFinding[];
  untestedAreas: string[];
  storageBytesAdded: number;
  browserDurationMs: number;
  checkCancelled: () => Promise<boolean>;
}
