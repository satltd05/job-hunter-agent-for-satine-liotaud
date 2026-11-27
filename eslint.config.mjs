import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Chrome extension: plain browser scripts sharing globals (no bundler).
    files: ["extension/**/*.js"],
    languageOptions: { sourceType: "script" },
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { caughtErrors: "none", varsIgnorePattern: "^JH$" }],
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".data/**", ".vercel/**", "ouvrir-job-hunter.cjs"]),
]);

export default eslintConfig;
