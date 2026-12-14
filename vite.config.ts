/*
 * @id     cmscore.vite_config
 * @do     define_config
 * @role   config
 * @layer  infra
 * @human  module — module « vite.config ».
 */
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  // Vite ne met PAS .env.local dans process.env (seules les clés VITE_* passent dans
  // import.meta.env) : on le lit ici, sinon le proxy retombe sur le port par défaut
  // et /api part chez un autre site du poste.
  const env = { ...loadEnv(mode, __dirname, ''), ...process.env };
  const API_PORT = Number(env.PORT || 3470);
  const CLIENT_PORT = Number(env.CLIENT_PORT || 5173);

  return {
    root: path.resolve(__dirname, 'client'),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'client/src'),
        '@shared': path.resolve(__dirname, 'shared'),
      },
      // React 19 (appli) vs React 18 (racine du monorepo) : un seul exemplaire, sinon « useEffect of null ».
      dedupe: ['react', 'react-dom'],
    },
    // Vite existe en deux exemplaires (racine et appli) : on transtype pour tsc, sans effet à l'exécution.
    plugins: [react(), tailwind()] as any[],
    server: {
      // 127.0.0.1 explicite : sans lui Vite se lie sur ::1 seul et un navigateur qui
      // résout localhost en IPv4 échoue alors que curl répond.
      host: '127.0.0.1',
      port: CLIENT_PORT,
      strictPort: true,
      proxy: {
        '/api': { target: `http://127.0.0.1:${API_PORT}`, changeOrigin: true },
        '/uploads': { target: `http://127.0.0.1:${API_PORT}`, changeOrigin: true },
      },
    },
    build: {
      outDir: path.resolve(__dirname, 'dist/client'),
      emptyOutDir: true,
    },
  };
});
