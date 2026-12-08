import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Flat ESLint config for the TanStack Start app-builder template. */
export default tseslint.config(
  {
    ignores: [
      "dist/**",
      ".output/**",
      ".vercel/**",
      ".nitro/**",
      "node_modules/**",
      "src/routeTree.gen.ts",
      // Generated third-party MapLibre bundle and obsolete map bootstraps.
      "android/app/src/main/assets/www/maplibre-gl.js",
      "android/app/src/main/assets/www/wn-app-fix.js",
      "android/app/src/main/assets/www/wn-force-osm.js",
      "android/app/src/main/assets/www/wn-map-boot.js",
      "android/app/src/main/assets/www/wn-patch.js",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node, maplibregl: "readonly" },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "off",
      // The WebView app intentionally tolerates optional native/browser APIs.
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  // Disable rules that conflict with Prettier formatting.
  prettier,
);
