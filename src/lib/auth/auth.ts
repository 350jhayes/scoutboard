import NextAuth, { CredentialsSignin, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { checkRateLimit, clientIp, RATE_LIMITS } from "@/lib/api/rate-limit";
import { verifyPassword } from "@/lib/auth/password";
import { DEMO_ROLES, ROLE_VALUES, demoEmailFor, isRole } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { getEnv } from "@/lib/env";
import { User } from "@/models/User";
import { SIGN_IN_PATH } from "@/lib/auth/access";

class RateLimitedSignin extends CredentialsSignin {
  override code = "rate_limited";
}

const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

const demoSchema = z.object({
  role: z.enum(ROLE_VALUES).refine((r) => DEMO_ROLES.includes(r)),
});

// Compared against when the email is unknown, so response time doesn't reveal
// which emails have accounts.
const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

async function enforceSigninLimit(request: Request, identifier: string): Promise<void> {
  const result = await checkRateLimit(
    "auth",
    `${clientIp(request.headers)}:${identifier}`,
    RATE_LIMITS.auth,
  );
  if (!result.allowed) throw new RateLimitedSignin();
}

function toAuthUser(user: { _id: unknown; email: string; name: string; role: string }) {
  if (!isRole(user.role)) return null;
  return { id: String(user._id), email: user.email, name: user.name, role: user.role };
}

function buildConfig(): NextAuthConfig {
  const env = getEnv();

  const providers: NextAuthConfig["providers"] = [
    Credentials({
      id: "credentials",
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        await enforceSigninLimit(request, email);

        await connectDB();
        const user = await User.findOne({ email }).select("+passwordHash");
        const valid = await verifyPassword(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !user.active || !valid) return null;

        await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
        return toAuthUser(user);
      },
    }),
  ];

  if (env.DEMO_MODE) {
    providers.push(
      Credentials({
        id: "demo",
        credentials: { role: {} },
        async authorize(raw, request) {
          const parsed = demoSchema.safeParse(raw);
          if (!parsed.success) return null;
          await enforceSigninLimit(request, `demo:${parsed.data.role}`);

          await connectDB();
          const user = await User.findOne({
            email: demoEmailFor(parsed.data.role),
            isDemo: true,
            active: true,
          });
          if (!user) return null;
          await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
          return toAuthUser(user);
        },
      }),
    );
  }

  return {
    secret: env.AUTH_SECRET,
    trustHost: true,
    session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
    pages: { signIn: SIGN_IN_PATH, error: SIGN_IN_PATH },
    providers,
    logger: {
      // Failed sign-ins are expected; log them briefly instead of as stack traces.
      error(error) {
        if (error instanceof CredentialsSignin) {
          console.warn(`[auth] sign-in rejected (${error.code})`);
          return;
        }
        console.error("[auth]", error);
      },
    },
    callbacks: {
      jwt({ token, user }) {
        if (user) {
          token.id = user.id;
          token.role = user.role;
        }
        return token;
      },
      session({ session, token }) {
        if (typeof token.id === "string") session.user.id = token.id;
        if (isRole(token.role)) session.user.role = token.role;
        return session;
      },
    },
  };
}

// Lazy config: env is read on first request, not at import time during `next build`.
export const { handlers, auth, signIn, signOut } = NextAuth(() => buildConfig());
