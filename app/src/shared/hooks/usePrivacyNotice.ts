import { useState } from "react";

const PRIVACY_KEY = "doctoria_privacy_accepted_v1";

export function clearPrivacyAccepted(): void {
  try {
    localStorage.removeItem(PRIVACY_KEY);
  } catch {
    // silent
  }
}

function readAccepted(): boolean {
  try {
    return localStorage.getItem(PRIVACY_KEY) === "accepted";
  } catch {
    return false;
  }
}

export function usePrivacyNotice() {
  // El aviso no se abre al cargar "/": lo dispara la interacción del portal.
  const [show, setShow] = useState(false);
  const [accepted, setAccepted] = useState(readAccepted);

  // Devuelve true si el aviso se abrió (todavía no estaba aceptado).
  const reveal = (): boolean => {
    if (accepted) return false;
    setShow(true);
    return true;
  };

  const resolve = (value: "accepted" | "dismissed") => {
    try {
      localStorage.setItem(PRIVACY_KEY, value);
    } catch {
      // silent — SSR o modo privado sin storage
    }
    if (value === "accepted") setAccepted(true);
    setShow(false);
  };

  const accept = () => resolve("accepted");
  const dismiss = () => resolve("dismissed");

  return { show, accepted, accept, dismiss, reveal };
}
