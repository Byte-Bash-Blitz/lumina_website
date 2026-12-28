import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: [
      '.trycloudflare.com', // TEMP: Cloudflare Quick Tunnel - remove when requested
    ],
  },
})
