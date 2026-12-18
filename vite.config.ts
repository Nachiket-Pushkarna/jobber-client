import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
        configure: (proxy) => {
          // The local SSH tunnel is HTTP, but the production gateway expects
          // HTTPS for its Secure session cookie. Tell Express that TLS ended
          // at the local development proxy.
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader('X-Forwarded-Proto', 'https');
          });
        }
      }
    }
  },
  // Yeh path resolution k lie
  resolve: {
    alias: {
      src: "/src",
    },
  },
})
