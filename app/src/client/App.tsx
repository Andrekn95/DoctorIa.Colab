import { useEffect, useMemo } from "react";
import { Outlet, useLocation } from "react-router";
import { routes } from "wasp/client/router";
import { Toaster } from "../client/components/ui/toaster";
import "./Main.css";
import { NavBar } from "./components/NavBar/NavBar";
import { marketingNavigationItems } from "./components/NavBar/constants";
import { ClinicalLayout } from "./components/clinical-layout/ClinicalLayout";
import { CookieConsentBanner } from "./components/cookie-consent/Banner";
import { FloatingVoiceAssistant } from "./components/FloatingVoiceAssistant";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { useAgendaLiveUpdates } from "./hooks/useAgendaLiveUpdates";
import { ActiveConsultationReturn } from "../clinical/consultation/ActiveConsultationReturn";
import { cn } from "./utils";

/**
 * use this component to wrap all child components
 * this is useful for templates, themes, and context
 */
export function App() {
  const location = useLocation();
  useAgendaLiveUpdates();
  const isMarketingPage = useMemo(() => {
    return (
      location.pathname === routes.LandingPageRoute.to ||
      location.pathname === "/producto"
    );
  }, [location]);

  const navigationItems = isMarketingPage
    ? marketingNavigationItems
    : [];

  const shouldDisplayAppNavBar = useMemo(() => {
    return (
      location.pathname !== routes.LoginRoute.build() &&
      location.pathname !== routes.SignupRoute.build()
    );
  }, [location]);

  // Consulta guiada por voz (CONS-01): pantalla completa y minimalista, sin
  // layout clínico ni asistente flotante (tiene su propio micrófono).
  const isConsultation = location.pathname.startsWith("/clinical/consulta/");

  const isClinicalArea = useMemo(() => {
    return (
      shouldDisplayAppNavBar &&
      (location.pathname.startsWith("/clinical") ||
        location.pathname === routes.AccountRoute.to)
    );
  }, [location, shouldDisplayAppNavBar]);

  useEffect(() => {
    if (
      import.meta.env.PROD &&
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // La PWA es una mejora progresiva: si falla, la app sigue funcionando.
      });
    }
  }, []);

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView();
      }
    }
  }, [location]);

  if (isConsultation) {
    return (
      <ErrorBoundary resetKey={location.pathname}>
        <Outlet />
        <Toaster position="top-center" />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary resetKey={location.pathname}>
      <div
        className={cn(
          "min-h-screen text-foreground",
          isClinicalArea ? "bg-transparent" : "bg-background"
        )}
      >
        {shouldDisplayAppNavBar ? (
          isClinicalArea ? (
            <ClinicalLayout>
              <Outlet />
            </ClinicalLayout>
          ) : (
            <>
              <ActiveConsultationReturn variant="floating" />
              <NavBar navigationItems={navigationItems} />
              <div className="max-w-(--breakpoint-2xl) mx-auto">
                <Outlet />
              </div>
            </>
          )
        ) : (
          <div className="max-w-(--breakpoint-2xl) mx-auto">
            <Outlet />
          </div>
        )}
      </div>
      <Toaster position="top-center" />
      <FloatingVoiceAssistant />
      <CookieConsentBanner />
    </ErrorBoundary>
  );
}
