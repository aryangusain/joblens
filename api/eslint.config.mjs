import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

// tseslint's recommended set already bans `any`.
export default defineConfig(
  globalIgnores(['src/generated/', 'dist/']),
  js.configs.recommended,
  tseslint.configs.recommended,
);
