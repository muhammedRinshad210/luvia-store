import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { siteConfig } from './src/config.ts';

function syncRobotsTxt() {
  return {
    name: 'sync-robots-txt',
    hooks: {
      'astro:config:setup': () => {
        const rootDir = path.dirname(fileURLToPath(import.meta.url));
        const publicDir = path.join(rootDir, 'public');
        const sitemapUrl = new URL('/sitemap-index.xml', siteConfig.siteUrl).toString();
        const content = siteConfig.noindex
          ? 'User-agent: *\nDisallow: /\n'
          : `User-agent: *\nAllow: /\n\nSitemap: ${sitemapUrl}\n`;
        fs.mkdirSync(publicDir, { recursive: true });
        fs.writeFileSync(path.join(publicDir, 'robots.txt'), content, 'utf8');
      },
    },
  };
}

export default defineConfig({
  site: siteConfig.siteUrl,
  output: 'static',
  integrations: [
    syncRobotsTxt(),
    ...(siteConfig.noindex
      ? []
      : [
          sitemap({
            filter: (page) => !page.endsWith('/404/') && !page.endsWith('/404'),
          }),
        ]),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  image: {
    responsiveStyles: false,
  },
});
