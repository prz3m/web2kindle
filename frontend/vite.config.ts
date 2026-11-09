import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true
  },
  server: {
    host: '127.0.0.1',
    port: 11000,
    proxy: {
      '/api': 'http://127.0.0.1:11001',
      '/queue': 'http://127.0.0.1:11001',
      '/send': 'http://127.0.0.1:11001',
      '/send-now': 'http://127.0.0.1:11001',
      '/health': 'http://127.0.0.1:11001'
    }
  }
})
