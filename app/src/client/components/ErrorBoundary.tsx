import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "./ui/button";
import { reportClientError } from "../services/errorReporting";

interface ErrorBoundaryProps {
  children: ReactNode;
  // Cambiar esta clave (p. ej. la ruta actual) reinicia el boundary tras un error.
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorId: string | null;
}

function createErrorId(): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(16).slice(2, 10);
  return `ERR-${random.toUpperCase()}`;
}

// ErrorBoundary global: evita la pantalla en blanco ante un error de render y
// muestra un mensaje neutro. No expone texto clínico ni detalles técnicos al
// usuario (RNF-002 / P5): en producción solo se registra el tipo de error y el
// identificador de referencia, nunca el mensaje ni props/estado.
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, errorId: null };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true, errorId: createErrorId() };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const firstFrame = (errorInfo.componentStack ?? "")
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0);

    if (import.meta.env.DEV) {
      console.error("[ErrorBoundary]", this.state.errorId, error, errorInfo);
      return;
    }

    console.error("[ErrorBoundary]", {
      errorId: this.state.errorId,
      name: error?.name,
      component: firstFrame,
    });

    void reportClientError({
      errorId: this.state.errorId ?? "ERR-UNKNOWN",
      name: error?.name?.slice(0, 60),
      area: window.location.pathname.split("/")[1]?.slice(0, 40) || "root",
      component: firstFrame?.slice(0, 120),
    });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorId: null });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorId: null });
  };

  private handleGoHome = () => {
    window.location.assign("/");
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        aria-live="assertive"
        className="flex min-h-[60vh] w-full items-center justify-center px-4 py-12"
      >
        <div className="w-full max-w-md rounded-2xl border border-outline-variant/60 bg-surface/80 p-6 text-center shadow-lg backdrop-blur">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15">
            <AlertTriangle
              className="size-6 text-amber-400"
              aria-hidden="true"
            />
          </div>
          <h1 className="text-lg font-semibold text-foreground">
            Algo salió mal
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            La aplicación encontró un error inesperado. Tus datos clínicos no se
            modificaron. Puedes reintentar o volver al inicio.
          </p>
          {this.state.errorId && (
            <p className="mt-3 font-mono text-[11px] text-muted-foreground">
              Referencia: {this.state.errorId}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={this.handleRetry}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Reintentar
            </Button>
            <Button onClick={this.handleGoHome}>
              <Home className="size-4" aria-hidden="true" />
              Ir al inicio
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
