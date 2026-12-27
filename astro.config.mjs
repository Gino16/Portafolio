import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { remarkMermaid } from './src/plugins/remark-mermaid.mjs';

// Cuando compres tu dominio propio (ej. https://ginoascencio.dev):
// 1. Cambia `site` a tu dominio.
// 2. Cambia `base` a '/'.
// 3. Agrega el archivo `public/CNAME` con tu dominio.
export default defineConfig({
  site: 'https://gino16.github.io',
  base: '/Portafolio',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: 'es',
        locales: {
          es: 'es-PE',
          en: 'en-US',
        },
      },
    }),
  ],
  markdown: {
    remarkPlugins: [remarkMermaid],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: false,
    },
  },
});
