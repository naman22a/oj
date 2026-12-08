import { defineConfig } from 'eslint/config';
import globals from 'globals';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default defineConfig([
    { files: ['**/*.{js,mjs,cjs,ts,mts,cts}'] },
    { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
    js.configs.recommended,
    ...tseslint.configs.recommended
]);
