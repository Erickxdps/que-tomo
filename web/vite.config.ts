import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  root: import.meta.dirname,
  // Hay dos versiones: la que entrega la API y la suelta, para un lugar que solo guarda archivos.
  // La suelta hace todo menos compartir bloqueos, porque eso necesita un servidor.
  define: { __API__: JSON.stringify(mode === "suelta" ? "" : "/api") },
  server: { proxy: { "/api": "http://127.0.0.1:3000" } },
  // Rutas relativas: la misma carpeta sirve en la raíz de un dominio o dentro de otra página.
  base: "./",
  publicDir: "publico",
  build: { outDir: mode === "suelta" ? "suelta" : "sitio", emptyOutDir: true, target: "es2022" },
  worker: { format: "es" },
  plugins: [react()],
}));
