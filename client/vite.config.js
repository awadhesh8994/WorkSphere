import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The dev server proxies the API and Socket.IO, so the browser sees ONE origin and cookies just work.
const API = process.env.VITE_PROXY_TARGET || "http://localhost:5000";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: API, changeOrigin: false },
      "/socket.io": { target: API, ws: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: { output: { manualChunks: { react: ["react", "react-dom", "react-router-dom"], charts: ["recharts"], forms: ["react-hook-form", "@hookform/resolvers", "zod"] } } },
  },
});
