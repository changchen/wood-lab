// @ts-check
import { defineConfig } from 'astro/config';
import editor from './scripts/local-editor.mjs';

const editing = process.env.WOOD_LAB_EDIT === '1';

// https://astro.build/config
export default defineConfig({
  site: 'https://changchen.github.io',
  base: '/wood-lab',
  ...(editing && {
    devToolbar: { enabled: false },
    vite: { plugins: [editor], server: { hmr: false } },
  }),
});
