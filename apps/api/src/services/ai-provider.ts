import { getConfig } from '../config';
import { sha256Hex } from '../security/crypto-vault';

export interface AiInvocationResult {
  usedAi: boolean;
  model: string;
  text: string | null;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  cached: boolean;
  fallbackReason?: string;
}

const responseCache = new Map<string, { text: string; model: string }>();

export async function invokeOptionalAiSummary(params: {
  tier: 'fast' | 'deep';
  prompt: string;
  remainingBudgetUsd: number;
}): Promise<AiInvocationResult> {
  const cfg = getConfig();
  const cacheKey = sha256Hex(`${params.tier}:${params.prompt}`);
  const cachedHit = responseCache.get(cacheKey);

  if (cachedHit) {
    return {
      usedAi: true,
      model: cachedHit.model,
      text: cachedHit.text,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      cached: true
    };
  }

  if (params.remainingBudgetUsd <= 0.0005) {
    return {
      usedAi: false,
      model: 'deterministic-engine',
      text: null,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      cached: false,
      fallbackReason: 'spending_limit_reached'
    };
  }

  if (cfg.geminiApiKey) {
    const model = params.tier === 'fast' ? cfg.geminiModelFast : cfg.geminiModelDeep;
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: params.prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 600 }
          })
        }
      );
      if (!res.ok) {
        return {
          usedAi: false,
          model: 'deterministic-engine',
          text: null,
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          cached: false,
          fallbackReason: `gemini_http_${res.status}`
        };
      }
      const data = (await res.json()) as any;
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
      const promptTokens = Number(data?.usageMetadata?.promptTokenCount || 0);
      const completionTokens = Number(data?.usageMetadata?.candidatesTokenCount || 0);
      const ratePer1k = params.tier === 'fast' ? 0.0003 : 0.0025;
      const estimatedCostUsd = Number((((promptTokens + completionTokens) / 1000) * ratePer1k).toFixed(6));

      if (text) {
        responseCache.set(cacheKey, { text, model });
      }
      return {
        usedAi: Boolean(text),
        model,
        text,
        promptTokens,
        completionTokens,
        estimatedCostUsd,
        cached: false
      };
    } catch {
      return {
        usedAi: false,
        model: 'deterministic-engine',
        text: null,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        cached: false,
        fallbackReason: 'gemini_network_error'
      };
    }
  }

  return {
    usedAi: false,
    model: 'deterministic-engine',
    text: null,
    promptTokens: 0,
    completionTokens: 0,
    estimatedCostUsd: 0,
    cached: false,
    fallbackReason: 'no_ai_api_key_configured'
  };
}
