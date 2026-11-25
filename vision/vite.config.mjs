import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const settings = loadEnv(mode, process.cwd(), 'CAREGUIDE_');
  return {
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: {
        '/ocr': {
          target: 'http://127.0.0.1:8787',
          changeOrigin: true,
          headers: { Origin: 'http://127.0.0.1:8787' },
          rewrite: path => path.replace(/^\/ocr/, '') || '/',
          configure(proxy) {
            proxy.on('proxyReq', request => {
              request.setHeader('Origin', 'http://127.0.0.1:8787');
            });
          },
        },
      },
      allowedHosts: settings.CAREGUIDE_TAILSCALE_HOST ? [settings.CAREGUIDE_TAILSCALE_HOST] : [],
    },
  };
});
