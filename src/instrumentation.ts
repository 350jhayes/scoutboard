/**
 * Runs once when a server instance starts. Validating env here makes a bad deploy fail
 * loudly at boot rather than on the first request.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("@/lib/env");
    getEnv();
  }
}
