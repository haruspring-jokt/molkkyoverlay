import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { getPanelToken, matchesPanelToken } from './server/panel-access.js';

export default defineConfig(({ command }) => {
  const token = command === 'serve' ? getPanelToken() : null;
  return {
    plugins: [react(), {
      name: 'protect-control-panel',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          res.setHeader('Referrer-Policy', 'no-referrer');
          const url = new URL(req.url, 'http://localhost');
          const isPanel = url.pathname === '/' || url.pathname === '/index.html'
            || (req.headers.accept?.includes('text/html') && !url.pathname.startsWith('/api/') && !/^\/output\/?$/.test(url.pathname));
          if (isPanel) res.setHeader('Cache-Control', 'no-store');
          if (isPanel && (url.searchParams.getAll('token').length !== 1 || !matchesPanelToken(url.searchParams.get('token'), token))) {
            res.statusCode = 403;
            res.end('Forbidden');
            return;
          }
          next();
        });
      },
    }],
    server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
  };
});
