import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Копия плагина для ночного CI (wp-env) — свой репозиторий и свои правила.
    // Plugin checkout for the nightly CI (wp-env) — its own repository and rules.
    ".plugin/**",
    "coverage/**",
  ]),
]);

export default eslintConfig;
