import { z } from 'zod';

export const LocaleSchema = z.enum(['en', 'fr', 'de']);
export const ThemeSchema = z.enum(['light', 'dark']);

export const RegisterSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  organizationName: z.string().min(2).max(120).optional(),
  preferredLocale: LocaleSchema.default('en')
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().length(6).optional()
});

export const CreateProjectSchema = z.object({
  name: z.string().min(2).max(140),
  description: z.string().max(1000).default(''),
  connectionType: z.enum(['url', 'github', 'zip', 'openapi', 'mobile', 'cli', 'infrastructure']),
  targetUrl: z.string().url().optional().or(z.literal('')),
  repoUrl: z.string().url().optional().or(z.literal('')),
  repoBranch: z.string().max(120).default('main'),
  openapiSpecJson: z.string().max(500_000).optional(),
  environmentType: z.enum(['sandbox', 'staging', 'production', 'local']).default('production')
});

export const CreateAccessCredentialSchema = z.object({
  projectId: z.string().min(1),
  label: z.string().min(2).max(120),
  accessMethod: z.enum([
    'public_url',
    'test_account',
    'multi_role_accounts',
    'sandbox_env',
    'staging_env',
    'authorized_production',
    'api_token',
    'git_token',
    'private_agent'
  ]),
  roleName: z.string().min(1).max(60).default('standard'),
  secretPayload: z.record(z.string(), z.string()),
  scopeConfirmed: z.boolean()
});

export const CreateAuditSchema = z.object({
  projectId: z.string().min(1),
  mode: z.enum(['complete_intelligent', 'specialized', 'beta_feature', 'scheduled', 'cli']),
  selectedModules: z
    .array(
      z.enum([
        'security',
        'functionality',
        'performance',
        'mobile',
        'ux_design',
        'code_architecture',
        'api_data',
        'accessibility_seo',
        'reliability_infra'
      ])
    )
    .default([]),
  environmentType: z.enum(['sandbox', 'staging', 'production', 'local']).default('production'),
  safeNonDestructive: z.boolean().default(true),
  scopeApproved: z.boolean(),
  accessCredentialIds: z.array(z.string()).default([]),
  authExploration: z
    .object({
      mode: z.enum(['none', 'login_existing', 'register_synthetic', 'register_and_login']).default('none'),
      loginUrlHint: z.string().max(500).optional(),
      signupUrlHint: z.string().max(500).optional()
    })
    .optional(),
  baselineAuditId: z.string().optional(),
  betaConfig: z
    .object({
      featureName: z.string().min(2).max(140),
      featureDescription: z.string().min(5).max(2000),
      expectedBehavior: z.string().min(5).max(2000),
      targetPathOrEndpoint: z.string().max(500).optional(),
      betaMode: z.enum(['quick_smoke', 'beta_quick', 'beta_deep']),
      proposedScenarios: z
        .array(
          z.object({
            id: z.string(),
            category: z.enum([
              'smoke',
              'happy_path',
              'negative',
              'edge_case',
              'role_based',
              'regression',
              'mobile',
              'cross_browser',
              'api',
              'performance'
            ]),
            title: z.string(),
            expectedOutcome: z.string()
          })
        )
        .default([])
    })
    .optional()
});

export const CreateScheduleSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().min(2).max(120),
  triggerType: z.enum(['daily', 'weekly', 'monthly', 'post_deploy', 'git_push', 'pre_release']),
  mode: z.enum(['complete_intelligent', 'specialized']).default('complete_intelligent'),
  selectedModules: z.array(z.string()).default([]),
  notifyMinSeverity: z.enum(['critical', 'high', 'medium', 'low']).default('high')
});
