import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const USER_AGENT =
  'StipsPlus/0.1 (Web; unofficial; +https://github.com/EyalShimshi/stips-plus)';

function localCookie(cookie: string): string {
  return cookie
    .split(/;(?=\s)/)
    .filter((part) => !/^\s*(domain|secure|samesite)\s*=/i.test(part))
    .join(';');
}

/**
 * The web client speaks the same protocol as the Android app. Stips sends no CORS headers and a browser
 * cannot set Referer/User-Agent, so a local, stateless relay performs that part. In dev it is Vite's proxy;
 * in production it is server/relay.mjs. Nothing is logged or stored on the way through.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/stips': {
        target: 'https://stips.co.il',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/stips/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader('Referer', 'https://stips.co.il/');
            proxyReq.setHeader('User-Agent', USER_AGENT);
            proxyReq.removeHeader('origin');
          });
          // The site's cookie may carry a Domain/Secure meant for stips.co.il; drop those so the
          // browser keeps it for localhost. The relay itself still stores nothing.
          proxy.on('proxyRes', (proxyRes) => {
            const cookies = proxyRes.headers['set-cookie'];
            if (cookies) proxyRes.headers['set-cookie'] = cookies.map(localCookie);
          });
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    server: { deps: { inline: ['@material/material-color-utilities'] } },
  },
});
