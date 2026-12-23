import { defineConfig } from 'astro/config';
import editor from './editor/server.mjs';

export default defineConfig({
  site: 'https://pyton-i.github.io',
  base: '/portfolio',
  trailingSlash: 'always',
  integrations: process.env.EDIT === '1' ? [editor()] : [], // только npm run edit
  devToolbar: { enabled: false },
  // старые адреса: две одинаковые страницы стали одной
  redirects: { '/udo-clay-2d': '/portfolio/udo-clay/', '/udo-clay-3d': '/portfolio/udo-clay/' },
});
