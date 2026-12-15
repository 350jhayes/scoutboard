import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AI_CONFIG } from "@/lib/ai/config";
import { SUMMARY_SYSTEM_PROMPT, summaryOutputSchema, type SummaryOutput } from "@/lib/ai/summary";
import { getEnv } from "@/lib/env";

/**
 * The only module that talks to the Claude API. Server-only: the key never reaches the
 * browser. Tests replace this module, so they never make a network call or spend money.
 */

let client: Anthropic | null = null;

export function aiEnabled(): boolean {
  return Boolean(getEnv().ANTHROPIC_API_KEY);
}

function getClient(): Anthropic {
  client ??= new Anthropic({
    apiKey: getEnv().ANTHROPIC_API_KEY,
    timeout: AI_CONFIG.timeoutMs,
    maxRetries: 1,
  });
  return client;
}

export type SummaryResult =
  | { ok: true; output: SummaryOutput; model: string }
  | { ok: false; reason: "refused" | "incomplete" };

/**
 * Asks Claude for a structured summary. If the model declines (a safety refusal), the API
 * re-runs the request on a fallback model inside the same call ("default" routing).
 * Network and API errors are thrown as the SDK's typed errors for the caller to map.
 */
export async function requestSummary(prompt: string): Promise<SummaryResult> {
  const response = await getClient().beta.messages.parse({
    model: AI_CONFIG.model,
    max_tokens: AI_CONFIG.maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SUMMARY_SYSTEM_PROMPT,
    messages: [{ role: "user", content: prompt }],
    output_config: {
      effort: AI_CONFIG.effort,
      format: betaZodOutputFormat(summaryOutputSchema),
    },
  });

  if (response.stop_reason === "refusal") return { ok: false, reason: "refused" };
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    return { ok: false, reason: "incomplete" };
  }
  // response.model is the model that actually answered (the fallback, if one ran).
  return { ok: true, output: response.parsed_output, model: response.model };
}
