/**
 * Seeding wipes and rewrites demo data, so it refuses to touch a database that might hold
 * real work: only a local MongoDB, or one explicitly marked as a demo (DEMO_MODE=true),
 * which is how the nightly reset and the live demo are configured.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function seedTargetProblem(env: Record<string, string | undefined>): string | null {
  const uri = env.MONGODB_URI;
  if (!uri) return "MONGODB_URI is not set.";
  if (env.DEMO_MODE === "true") return null;
  const hosts = hostsOf(uri);
  if (hosts.length > 0 && hosts.every((h) => LOCAL_HOSTS.has(h))) return null;
  return "Refusing to seed a non-local database without DEMO_MODE=true: seeding replaces its data.";
}

/** Host names from a mongodb:// or mongodb+srv:// URI (credentials and ports removed). */
function hostsOf(uri: string): string[] {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)/.exec(uri);
  if (!match?.[1]) return [];
  return match[1]
    .split(",")
    .map((host) =>
      host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0]!,
    );
}
