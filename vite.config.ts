import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The API middleware pulls in the server (DB, auth env validation, RAG/native
// deps). Only load it for `vite` / `vite preview` — a production frontend
// build must not require server secrets such as AUTH_SESSION_SECRET.
export default defineConfig(async ({ command }) => {
  const plugins = [react()];
  if (command === 'serve') {
    const { apiMiddleware } = await import('./server/apiMiddleware.mjs');
    plugins.push(apiMiddleware());
  }
  return {
    plugins,
    server: {
      port: 3000,
      host: true,
    },
  };
});
