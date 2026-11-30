import { useState } from "react";

const PRIVACY_KEY = "doctoria_privacy_accepted_v1";

export function clearPrivacyAccepted(): void {
  try {
    localStorage.removeItem(PRIVACY_KEY);
  } catch {
    // silent
  }
}

export function usePrivacyNotice() {
  // El aviso no se abre al cargar "/": lo dispara la interacción del portal.
  const [show, setShow] = useState(false);

  const reveal = () => setShow(true);

  const resolve = (value: "accepted" | "dismissed") => {
    try {
      localStorage.setItem(PRIVACY_KEY, value);
    } catch {
      // silent — SSR o modo privado sin storage
    }
    setShow(false);
  };

  const accept = () => resolve("accepted");
  const dismiss = () => resolve("dismissed");

  return { show, accept, dismiss, reveal };
}
