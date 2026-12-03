import tailwindcss from "@tailwindcss/vite";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "vite";
import { wasp } from "wasp/client/vite";

// En WSL, los cambios hechos desde Windows sobre /mnt/* no emiten eventos inotify;
// sin polling, Vite no detecta las ediciones y sirve módulos obsoletos.
// .wasp/ queda fuera: polear sus ~2k archivos generados satura la E/S de /mnt y
// el SDK solo se regenera al reiniciar `wasp start`.
const runsOnWindowsMount = process.cwd().startsWith("/mnt/");

export default defineConfig({
  plugins: [wasp(), tailwindcss()],
  // En /mnt (y más aún bajo OneDrive) Windows bloquea el rename de
  // node_modules/.vite/deps (EACCES) y la página queda recargando en blanco:
  // la caché de dependencias va al disco Linux de WSL.
  cacheDir: runsOnWindowsMount
    ? path.join(os.tmpdir(), "doctoria-vite-cache")
    : undefined,
  server: {
    open: true,
    // Si el 3000 está ocupado (otro `wasp start` abierto), Vite saltaría al 3001
    // y le quitaría el puerto al servidor: la app quedaría en blanco sin error claro.
    port: 3000,
    strictPort: true,
    watch: runsOnWindowsMount
      ? {
          usePolling: true,
          interval: 500,
          binaryInterval: 1500,
          ignored: ["**/.wasp/**", "**/migrations/**"],
        }
      : undefined,
  },
});
