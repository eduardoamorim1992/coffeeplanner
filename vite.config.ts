import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    proxy: {
      // Só as funções da API vão para o servidor local. O código compartilhado em
      // api/_lib (preços, CPF/CNPJ) também é importado pelas telas: quem serve é o Vite.
      "^/api/(?!_lib/)": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
    },
  },
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Bibliotecas grandes em arquivos próprios (cache do navegador entre deploys).
        // Função (e não objeto) para não arrastar dependências compartilhadas,
        // como clsx, para dentro do chunk de gráficos (por isso clsx vai explícito no base).
        manualChunks(id) {
          // Helper de CommonJS usado por vários pacotes: fica no chunk base.
          if (id.includes("commonjsHelpers")) return "react";
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light|lodash|react-smooth|recharts-scale|eventemitter3|fast-equals)[\\/]/.test(id)) return "charts";
          if (/[\\/]node_modules[\\/]@supabase[\\/]/.test(id)) return "supabase";
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|@remix-run|clsx|tailwind-merge)[\\/]/.test(id)) return "react";
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});