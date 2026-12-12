/** Loads .env.local then .env for scripts (Next.js does this itself for the app). */
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // File is optional.
  }
}
