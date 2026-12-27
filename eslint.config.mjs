import prettier from "eslint-config-prettier/flat";
import astro from "eslint-plugin-astro";
import tseslint from "typescript-eslint";

export default [
    { ignores: ["dist/**", ".astro/**", "node_modules/**"] },
    ...tseslint.configs.recommended,
    ...astro.configs.recommended,
    prettier,
];
