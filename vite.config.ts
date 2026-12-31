import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  const siteUrlRaw = (process.env.VITE_SITE_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');

  return {
    // Use relative asset paths so the static build works both at root (/)
    // and under GitHub Pages repository subpaths (/<repo-name>/).
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Converts relative ./og-image.png into an absolute HTTPS URL (required by X/LINE/Discord crawlers)
      // and injects og:url + canonical link whenever VITE_SITE_URL or APP_URL is available.
      {
        name: 'resolve-og-absolute-urls',
        transformIndexHtml(html: string) {
          if (!siteUrlRaw || !/^https?:\/\//i.test(siteUrlRaw)) {
            return html;
          }
          const absoluteOgImage = `${siteUrlRaw}/og-image.png`;
          const canonicalTags = `\n    <link rel="canonical" href="${siteUrlRaw}/" />\n    <meta property="og:url" content="${siteUrlRaw}/" />`;
          return html
            .replace(/content="\.\/og-image\.png"/g, `content="${absoluteOgImage}"`)
            .replace('<meta property="og:type" content="website" />', `<meta property="og:type" content="website" />${canonicalTags}`);
        },
      },
      // Copies src/assets into dist/ and prepares GitHub Pages SPA files
      // (404.html fallback + .nojekyll) on production builds.
      {
        name: 'prepare-static-pages-dist',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const indexHtml = path.join(distDir, 'index.html');
          if (fs.existsSync(indexHtml)) {
            fs.copyFileSync(indexHtml, path.join(distDir, '404.html'));
            fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
