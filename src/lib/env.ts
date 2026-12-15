import { z } from "zod";

/**
 * Environment variables, validated with Zod. Secrets only ever come from here.
 * Validated at server startup by src/instrumentation.ts so a misconfigured deploy
 * fails immediately with a readable message instead of at the first request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z
    .string({ error: "MONGODB_URI is required" })
    .regex(/^mongodb(\+srv)?:\/\//, "MONGODB_URI must be a mongodb:// or mongodb+srv:// URI"),
  AUTH_SECRET: z
    .string({ error: "AUTH_SECRET is required (generate with: openssl rand -base64 32)" })
    .min(32, "AUTH_SECRET must be at least 32 characters"),
  AUTH_URL: z.url().optional(),
  DEMO_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  // Error tracking (optional). Unset: Sentry is off. See src/lib/observability.ts.
  NEXT_PUBLIC_SENTRY_DSN: z.url("NEXT_PUBLIC_SENTRY_DSN must be a URL").optional(),
  // AI scouting summaries (optional). Unset: the feature is hidden. See src/lib/ai/.
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // Live board collaboration (optional). Unset: boards work as before, without live
  // updates or presence. See src/lib/realtime/.
  ABLY_API_KEY: z
    .string()
    .regex(/^[^.:\s]+\.[^.:\s]+:\S+$/, "ABLY_API_KEY must look like appId.keyId:secret")
    .optional(),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${issues}\nSee .env.example.`);
  }
  return result.data;
}

let cached: Env | null = null;

export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Test-only: forget the cached env after mutating process.env. */
export function resetEnvCache(): void {
  cached = null;
}
