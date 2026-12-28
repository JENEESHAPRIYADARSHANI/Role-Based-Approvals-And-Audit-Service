import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', 'PORT');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      // The browser calls /api/... and Vite passes it to the backend, so no CORS setup is needed.
      proxy: { '/api': { target: `http://localhost:${env.PORT ?? 3000}`, rewrite: (path) => path.replace(/^\/api/, '') } },
    },
  };
});
