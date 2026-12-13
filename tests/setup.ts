import { resetEnvCache } from "@/lib/env";

// Deterministic env for every test file. Integration tests override MONGODB_URI.
process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-0123";
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:1/not-connected";
process.env.DEMO_MODE = "true";
resetEnvCache();
