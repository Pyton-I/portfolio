import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://pyton-i.github.io',
  base: '/portfolio',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  // старые адреса: две одинаковые страницы стали одной
  redirects: { '/udo-clay-2d': '/portfolio/udo-clay/', '/udo-clay-3d': '/portfolio/udo-clay/' },
});
