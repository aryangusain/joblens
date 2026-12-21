import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// tseslint's recommended set already bans `any`.
export default defineConfig(js.configs.recommended, tseslint.configs.recommended);
