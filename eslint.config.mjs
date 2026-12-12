import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

/**
 * Project guardrails enforced by lint (see CLAUDE.md):
 * - Role strings live only in src/lib/auth/roles.ts.
 * - No hardcoded hex colors in components/pages: use Tailwind theme tokens.
 */
const ROLE_LITERAL = "/^(admin|gm|scout|analyst|coach)$/";

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "next-env.d.ts",
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": ["warn", { allow: ["warn", "error", "info"] }],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["src/lib/auth/roles.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `Literal[value=${ROLE_LITERAL}]`,
          message: "Don't hardcode role strings. Import ROLES from @/lib/auth/roles.",
        },
      ],
    },
  },
  {
    files: ["src/components/**/*.tsx", "src/app/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `Literal[value=${ROLE_LITERAL}]`,
          message: "Don't hardcode role strings. Import ROLES from @/lib/auth/roles.",
        },
        {
          selector: "Literal[value=/#[0-9a-fA-F]{3,8}\\b/]",
          message: "No hardcoded hex colors. Use a Tailwind theme token from globals.css.",
        },
        {
          selector: "TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b/]",
          message: "No hardcoded hex colors. Use a Tailwind theme token from globals.css.",
        },
      ],
    },
  },
];

export default config;
