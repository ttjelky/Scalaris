import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// Адреса бекенду для dev-проксі: VITE_API_PROXY_TARGET у frontend/.env
// (раніше змінна була в .env.example, але конфіг її ігнорував).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backend = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000'

  return {
    plugins: [react(), basicSsl()],
    server: {
      host: '0.0.0.0',
      port: 5174,
      proxy: {
        '/api': { target: backend, changeOrigin: true, secure: false, ws: true },
        '/media': { target: backend, changeOrigin: true, secure: false },
      },
    },
  }
})
