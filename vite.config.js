import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.js'],
    // Repairs localStorage under Node 25, whose inert built-in WebStorage global
    // shadows jsdom's. See the comment in vitest.setup.js.
    setupFiles: ['./vitest.setup.js'],
  },
})
