import { FormEvent, useEffect, useRef, useState } from "react";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { useNavigate } from "react-router";
import {
  login,
  signup,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
} from "wasp/client/auth";
import { Button } from "../client/components/ui/button";
import { Input } from "../client/components/ui/input";
import { useAction } from "wasp/client/operations";
import { directVerifyUserEmail, requestPatientLink } from "wasp/client/operations";
import { AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react";

const fieldClass =
  "bg-surface/60 border-outline-variant text-foreground placeholder:text-muted-foreground focus-visible:ring-primary";

function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className="text-xs font-medium text-red-400" role="alert">
      {message}
    </p>
  );
}

function FieldSuccess({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className="text-xs font-medium text-emerald-400" role="status">
      {message}
    </p>
  );
}

const hvqLabelClass = "mb-1.5 block text-sm font-semibold text-white";
const hvqHelpClass = "mt-1.5 text-xs leading-relaxed text-white/90";
const hvqInputClass =
  "h-12 rounded-xl border-0 bg-white px-4 text-slate-900 shadow-sm placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";
const hvqCapsuleLinkClass =
  "flex items-center justify-center whitespace-nowrap rounded-full border-2 border-white bg-transparent px-2 py-2.5 text-center text-xs font-medium text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:text-sm";

// Recovery link: same height as the input field (h-12 rounded-xl ≈ 48px)
const hvqRecoveryLinkClass =
  "inline-flex h-[48px] items-center justify-center whitespace-nowrap rounded-full border-2 border-white bg-transparent px-2 py-1.5 text-center text-xs font-medium leading-none text-white transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:h-[48px] sm:text-sm";

const LOGIN_VALIDATION_DELAY_MS = 800;

function validateLoginEmail(value: string): string | null {
  const emailValue = value.trim();
  if (!emailValue) return "Ingresa tu correo electrónico.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
    return "Ingresa un correo electrónico válido.";
  }
  return null;
}

function validateLoginPassword(value: string): string | null {
  if (!value) return "Ingresa tu contraseña.";
  if (value.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!/\d/.test(value)) return "La contraseña debe contener al menos un número.";
  return null;
}

function scheduleValidation(
  timer: { current: ReturnType<typeof setTimeout> | null },
  validate: () => void,
): void {
  if (timer.current !== null) clearTimeout(timer.current);
  timer.current = setTimeout(() => {
    timer.current = null;
    validate();
  }, LOGIN_VALIDATION_DELAY_MS);
}

export function LoginFormES() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const emailValidationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const passwordValidationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleEmailBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if (emailValidationTimer.current !== null) {
      clearTimeout(emailValidationTimer.current);
      emailValidationTimer.current = null;
    }
    setEmailError(validateLoginEmail(event.target.value));
  };

  const handlePasswordBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if (passwordValidationTimer.current !== null) {
      clearTimeout(passwordValidationTimer.current);
      passwordValidationTimer.current = null;
    }
    setPasswordError(validateLoginPassword(event.target.value));
  };

  useEffect(() => {
    return () => {
      if (emailValidationTimer.current !== null) {
        clearTimeout(emailValidationTimer.current);
      }
      if (passwordValidationTimer.current !== null) {
        clearTimeout(passwordValidationTimer.current);
      }
    };
  }, []);

  const directVerifyFn = useAction(directVerifyUserEmail);

  const handleDirectVerify = async () => {
    if (!email.trim()) {
      setError("Ingresa primero tu correo para verificarlo.");
      return;
    }
    if (!password) {
      setError("Ingresa tu contraseña para verificar la cuenta.");
      return;
    }
    setVerifying(true);
    try {
      const res: any = await directVerifyFn({
        email: email.trim(),
        password,
      });
      setVerifyNotice(res?.message || "Cuenta verificada con éxito. Ya puedes ingresar con tu contraseña.");
      setError(null);
    } catch (err: any) {
      setError(err?.message || "No se pudo verificar la cuenta.");
    } finally {
      setVerifying(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (emailValidationTimer.current !== null) {
      clearTimeout(emailValidationTimer.current);
      emailValidationTimer.current = null;
    }
    if (passwordValidationTimer.current !== null) {
      clearTimeout(passwordValidationTimer.current);
      passwordValidationTimer.current = null;
    }
    setError(null);
    setVerifyNotice(null);
    setLoading(true);
    try {
      await login({ email, password });
      navigate("/post-login", { replace: true });
    } catch (err: any) {
      setError(err?.message ?? "No se pudo iniciar sesión. Verifica tus credenciales.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit}>
      <div className="space-y-5">
        <div>
          <label htmlFor="login-email" className={hvqLabelClass}>
            Correo electrónico
          </label>
          <Input
            id="login-email"
            className={hvqInputClass}
            type="email"
            autoComplete="email"
            required
            placeholder="nombre@correo.com"
            aria-describedby={emailError ? "login-email-error" : undefined}
            aria-invalid={emailError ? "true" : "false"}
            value={email}
            onChange={(e) => {
              const nextEmail = e.target.value;
              setEmail(nextEmail);
              setEmailError(null);
              scheduleValidation(emailValidationTimer, () =>
                setEmailError(validateLoginEmail(nextEmail)),
              );
            }}
            onBlur={handleEmailBlur}
          />
          {emailError && (
            <p
              id="login-email-error"
              role="alert"
              className="mt-1.5 text-xs font-medium text-red-400"
            >
              {emailError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className={hvqLabelClass}>
            Contraseña
          </label>
          <div className="relative">
            <Input
              id="login-password"
              className={`${hvqInputClass} pr-12`}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="Tu contraseña"
              aria-describedby={
                passwordError
                  ? "login-password-error"
                  : undefined
              }
              aria-invalid={passwordError ? "true" : "false"}
              value={password}
              onChange={(e) => {
                const nextPassword = e.target.value;
                setPassword(nextPassword);
                setPasswordError(null);
                scheduleValidation(passwordValidationTimer, () =>
                  setPasswordError(validateLoginPassword(nextPassword)),
                );
              }}
              onBlur={handlePasswordBlur}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={showPassword}
              aria-controls="login-password"
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e183e]/40"
            >
              {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
        {passwordError && (
          <p
            id="login-password-error"
            role="alert"
            className="mt-1.5 text-xs font-medium text-red-400"
          >
            {passwordError}
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="flex gap-2.5 rounded-xl border-2 border-white/60 bg-black/25 p-3 text-xs font-medium text-white"
          >
            <AlertCircle className="mt-px size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-2">
              <p>{error}</p>
              <button
                type="button"
                onClick={handleDirectVerify}
                disabled={verifying}
                className="text-left font-semibold text-white underline underline-offset-2 hover:text-white/80 disabled:opacity-60"
              >
                {verifying ? "Activando cuenta..." : "¿No recibiste el correo de activación? Haz clic aquí para activar tu cuenta"}
              </button>
            </div>
          </div>
        )}

        {verifyNotice && (
          <div
            role="status"
            className="flex gap-2.5 rounded-xl border-2 border-white/60 bg-white/15 p-3 text-xs font-medium text-white"
          >
            <CheckCircle2 className="mt-px size-4 shrink-0" aria-hidden="true" />
            <p>{verifyNotice}</p>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-6 w-full cursor-pointer rounded-full bg-gradient-to-br from-[#8e183e] to-[#7a1234] px-4 py-3.5 text-base font-bold text-white shadow-2xl transition-all duration-200 hover:translate-y-1 hover:shadow-xl active:translate-y-0 active:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8e183e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#7a1234] group/data-[state=disabled]:cursor-not-allowed group/data-[state=disabled]:opacity-50 relative overflow-hidden"
      >
        {loading ? "Ingresando…" : "Iniciar sesión"}
        <svg
          className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/90 group-data-[state=disabled]:opacity-0 transition-transform duration-200 group-hover:rotate-180 group-data-[state=disabled]:transition-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
      </button>

      <div className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <WaspRouterLink to={routes.RequestPasswordResetRoute.to} className="inline text-xs font-light text-white/70 transition hover:text-white underline whitespace-nowrap focus-visible:outline-none focus-visible:ring focus-visible:ring-white/70 m-0 p-0">
          Recuperar contraseña
        </WaspRouterLink>
        <WaspRouterLink to={routes.SignupRoute.to} className="inline text-xs font-light text-white/70 transition hover:text-white underline whitespace-nowrap focus-visible:outline-none focus-visible:ring focus-visible:ring-white/70 m-0 p-0">
          Regístrate
        </WaspRouterLink>
      </div>
    </form>
  );
}

export function SignupFormES() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tipoDocumento, setTipoDocumento] = useState<"CEDULA" | "PASAPORTE" | "OTRO">("CEDULA");
  const [documento, setDocumento] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const directVerifyFn = useAction(directVerifyUserEmail);
  const requestPatientLinkFn = useAction(requestPatientLink);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      if (!documento.trim()) {
        setError("Ingresa tu número de documento de identidad.");
        setLoading(false);
        return;
      }

      // 1. Registro estándar nativo de Wasp
      const signupRes = await signup({
        email: email.trim(),
        password,
        username: email.trim().split("@")[0],
        isAdmin: false,
      });

      if (!signupRes.success) {
        setError("No se pudo completar el registro. Verifica los datos.");
        setLoading(false);
        return;
      }

      // 2. Iniciar sesión (con auto-verificación directa para evitar bloqueo de Resend sandbox)
      try {
        await login({ email: email.trim(), password });
      } catch {
        try {
          await directVerifyFn({ email: email.trim(), password });
          await login({ email: email.trim(), password });
        } catch {
          // Continuar
        }
      }

      // 3. Crear la solicitud de vinculación en PostgreSQL
      try {
        await requestPatientLinkFn({
          tipoDocumento,
          documento: documento.trim(),
          paisEmisor: "EC",
        });
      } catch (linkErr: any) {
        console.error("Error al registrar solicitud de vinculación:", linkErr);
      }

      navigate("/post-login", { replace: true });
    } catch (err: any) {
      setError(err?.message ?? "No se pudo completar el registro.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="mono-label text-[11px] uppercase tracking-wider text-muted-foreground">
          Tipo de Documento
        </label>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setTipoDocumento("CEDULA")}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
              tipoDocumento === "CEDULA"
                ? "border-primary bg-primary/10 text-primary shadow-sm"
                : "border-outline-variant text-muted-foreground hover:bg-surface-container"
            }`}
          >
            Cédula
          </button>
          <button
            type="button"
            onClick={() => setTipoDocumento("PASAPORTE")}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
              tipoDocumento === "PASAPORTE"
                ? "border-primary bg-primary/10 text-primary shadow-sm"
                : "border-outline-variant text-muted-foreground hover:bg-surface-container"
            }`}
          >
            Pasaporte
          </button>
          <button
            type="button"
            onClick={() => setTipoDocumento("OTRO")}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
              tipoDocumento === "OTRO"
                ? "border-primary bg-primary/10 text-primary shadow-sm"
                : "border-outline-variant text-muted-foreground hover:bg-surface-container"
            }`}
          >
            Otro / PAC
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="mono-label text-[11px] uppercase tracking-wider text-muted-foreground">
          {tipoDocumento === "CEDULA"
            ? "Número de Cédula (10 dígitos)"
            : tipoDocumento === "PASAPORTE"
            ? "Número de Pasaporte"
            : "Número de Documento o Código PAC"}
        </label>
        <Input
          className={fieldClass}
          type="text"
          required
          placeholder={
            tipoDocumento === "CEDULA"
              ? "Ej: 1710034065"
              : tipoDocumento === "PASAPORTE"
              ? "Ej: A1234567"
              : "Ej: PAC-011"
          }
          value={documento}
          onChange={(e) => setDocumento(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <label className="mono-label text-[11px] uppercase tracking-wider text-muted-foreground">
          Correo electrónico
        </label>
        <Input
          className={fieldClass}
          type="email"
          autoComplete="email"
          required
          placeholder="paciente@doctoria.app"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label className="mono-label text-[11px] uppercase tracking-wider text-muted-foreground">
          Contraseña
        </label>
        <Input
          className={fieldClass}
          type="password"
          autoComplete="new-password"
          required
          placeholder="Mínimo 8 caracteres"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <FieldError message={error} />
      <FieldSuccess message={success} />
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Registrando…" : "Crear cuenta y solicitar vinculación"}
      </Button>
      <p className="text-center text-sm font-medium text-muted-foreground">
        ¿Ya tienes cuenta?{" "}
        <WaspRouterLink
          to={routes.LoginRoute.to}
          className="text-primary underline underline-offset-2"
        >
          Inicia sesión
        </WaspRouterLink>
      </p>
    </form>
  );
}

export function RequestPasswordResetFormES() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await requestPasswordReset({ email });
      setSuccess("Te enviamos un enlace a tu correo para restablecer la contraseña.");
      setEmail("");
    } catch (err: any) {
      setError(err?.message ?? "No se pudo enviar el enlace. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="mono-label text-[11px] uppercase tracking-wider text-muted-foreground">
          Correo electrónico
        </label>
        <Input
          className={fieldClass}
          type="email"
          autoComplete="email"
          required
          placeholder="medico@doctoria.app"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <FieldError message={error} />
      <FieldSuccess message={success} />
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Enviando…" : "Enviar enlace"}
      </Button>
      <p className="text-center text-sm font-medium text-muted-foreground">
        <WaspRouterLink
          to={routes.LoginRoute.to}
          className="text-primary underline underline-offset-2"
        >
          Volver a iniciar sesión
        </WaspRouterLink>
      </p>
    </form>
  );
}

export function ResetPasswordFormES() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const token =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("token")
      : null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError("Falta el token de restablecimiento en la URL.");
      return;
    }
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await resetPassword({ token, password });
      if (res.success) {
        setSuccess("Contraseña actualizada. Ya puedes iniciar sesión.");
        setPassword("");
      } else {
        setError("No se pudo restablecer la contraseña. El enlace puede haber expirado.");
      }
    } catch (err: any) {
      setError(err?.message ?? "No se pudo restablecer la contraseña.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="mono-label text-[11px] uppercase tracking-wider text-muted-foreground">
          Nueva contraseña
        </label>
        <Input
          className={fieldClass}
          type="password"
          autoComplete="new-password"
          required
          placeholder="Mínimo 8 caracteres"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <FieldError message={error} />
      <FieldSuccess message={success} />
      <Button type="submit" className="w-full" disabled={loading || !token}>
        {loading ? "Guardando…" : "Restablecer contraseña"}
      </Button>
      <p className="text-center text-sm font-medium text-muted-foreground">
        <WaspRouterLink
          to={routes.LoginRoute.to}
          className="text-primary underline underline-offset-2"
        >
          Ir a iniciar sesión
        </WaspRouterLink>
      </p>
    </form>
  );
}

export function VerifyEmailFormES() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const token =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("token")
      : null;

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!token) {
        if (active) {
          setLoading(false);
          setError("Falta el token de verificación en la URL.");
        }
        return;
      }
      try {
        const res = await verifyEmail({ token });
        if (active) {
          if (res.success) {
            setSuccess("Correo verificado correctamente. Ya puedes iniciar sesión.");
          } else {
            setError(res.reason ?? "No se pudo verificar el correo.");
          }
        }
      } catch (err: any) {
        if (active) setError(err?.message ?? "No se pudo verificar el correo.");
      } finally {
        if (active) setLoading(false);
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="space-y-4">
      {loading && (
        <p className="text-sm font-medium text-muted-foreground">
          Verificando tu correo…
        </p>
      )}
      <FieldError message={error} />
      <FieldSuccess message={success} />
      <p className="text-center text-sm font-medium text-muted-foreground">
        <WaspRouterLink
          to={routes.LoginRoute.to}
          className="text-primary underline underline-offset-2"
        >
          Ir a iniciar sesión
        </WaspRouterLink>
      </p>
    </div>
  );
}
