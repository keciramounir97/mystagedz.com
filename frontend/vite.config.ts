import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "fs";
import { resolve } from "path";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";

const apiProxyTarget =
  process.env.VITE_API_PROXY_TARGET || "http://localhost:5000";

const legacyHtmlFallback = () => ({
  name: "legacy-html-fallback",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = req.url || "";
      const path = url.split("?")[0];
      if (path.endsWith(".html") && !path.startsWith("/assets/")) {
        const template = readFileSync(
          resolve(__dirname, "index.html"),
          "utf-8",
        );
        const html = await server.transformIndexHtml(url, template);
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html");
        res.end(html);
        return;
      }
      next();
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  base: "/",
  plugins: [legacyHtmlFallback(), react()],
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom"],
          router: ["react-router-dom"],
          ui: ["@heroicons/react", "react-hot-toast"],
          charts: ["recharts"],
          animations: ["framer-motion"],
          forms: ["react-hook-form", "zod"],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    proxy: {
      "/api": {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: false,
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version),
    __API_URL__: JSON.stringify(
      process.env.VITE_API_URL || "http://localhost:5000",
    ),
    __BASE_URL__: JSON.stringify(
      process.env.VITE_BASE_URL || "http://localhost:5173",
    ),
  },
  preview: {
    port: 5173,
    strictPort: true,
    host: true,
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-router-dom",
      "@heroicons/react",
      "react-hot-toast",
      "recharts",
      "framer-motion",
      "react-hook-form",
      "zod",
      "axios",
    ],
  },
  css: {
    postcss: {
      plugins: [tailwindcss, autoprefixer],
    },
  },
});
