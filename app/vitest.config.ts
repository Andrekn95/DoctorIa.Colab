import { defineConfig } from "vitest/config";
import { config as loadEnv } from "dotenv";
import { expand } from "dotenv-expand";

// Carga .env.server (mismo archivo que usa `wasp start`) para que los tests
// que importan `wasp/server` pasen la validación de variables de entorno.
loadEnv({ path: ".env.server", quiet: true });
expand(loadEnv({ path: ".env.server", quiet: true }));

// El schema de env de Wasp solo acepta NODE_ENV=development|production;
// vitest inyecta "test", así que se normaliza antes de importar wasp/server.
process.env.NODE_ENV = "development";
// Clave dummy: el SDK de Wasp inicializa el email sender (Resend) al importar
// `wasp/server` y el constructor lanza si la clave está vacía. Ningún test envía emails.
if (!process.env.RESEND_API_KEY) process.env.RESEND_API_KEY = "re_test_dummy_key";
// Con `wasp db start` la DATABASE_URL va comentada en .env.server; los tests
// solo necesitan que exista para validar el env (no se conectan a la BD).
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/doctoria_test";
}

export default defineConfig({
  // Los tests importan componentes .tsx; el tsconfig de la app usa
  // jsx:"preserve" (para el build con Vite), así que aquí se compila JSX.
  // Vite 8 transforma con oxc (las opciones de esbuild se ignoran).
  oxc: {
    jsx: {
      runtime: "automatic",
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    environment: "node",
    globals: false,
  },
});
