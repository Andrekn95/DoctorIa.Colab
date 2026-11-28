import type { ReactNode } from "react";

// Layout de acceso con identidad Hospital Vozandes Quito (Manual de Marca 2026).
// Sobre la tarjeta borgoña el imagotipo va en blanco puro (variante permitida).
export function HvqAuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 pt-10 pb-16 sm:pb-8">
      <div className="fixed inset-0 overflow-hidden bg-slate-50" aria-hidden="true">
        <img
          src="/hvq-entrada.webp"
          alt=""
          className="h-full w-full object-cover object-[center_35%]"
        />
      </div>

      <main className="relative z-10 w-full max-w-sm">
        <div className="rounded-3xl border-2 border-white/40 bg-gradient-to-b from-[#8e183e] via-[#7a1234] to-[#590a24] p-8 text-white shadow-2xl">
          <img
            src="/Logo1.png"
            alt="Hospital Vozandes Quito — A la gloria de Dios y al servicio del Ecuador"
            width={2560}
            height={573}
            className="mx-auto h-auto w-full max-w-[300px] object-contain brightness-0 invert"
          />
          {children}
        </div>
      </main>

      <div className="fixed right-4 bottom-4 z-10 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 shadow-sm">
        <span className="text-xs font-medium text-[#58595b]">Powered by DoctorIA</span>
        <img
          src="/logo.jpeg"
          alt=""
          aria-hidden="true"
          className="h-6 w-6 rounded-full border border-white/30 object-cover"
        />
      </div>
    </div>
  );
}
