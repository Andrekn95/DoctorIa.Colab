import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { wasp } from "wasp/client/vite";

// En WSL, los cambios hechos desde Windows sobre /mnt/* no emiten eventos inotify;
// sin polling, Vite no detecta las ediciones y sirve módulos obsoletos.
// .wasp/ queda fuera: polear sus ~2k archivos generados satura la E/S de /mnt y
// el SDK solo se regenera al reiniciar `wasp start`.
const runsOnWindowsMount = process.cwd().startsWith("/mnt/");

export default defineConfig({
  plugins: [wasp(), tailwindcss()],
  server: {
    open: true,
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
