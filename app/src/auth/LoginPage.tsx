import { HvqAuthLayout } from "./HvqAuthLayout";
import { useRedirectIfLoggedIn } from "./hooks/useRedirectIfLoggedIn";
import { LoginFormES } from "./AuthForms";

export function LoginPage() {
  useRedirectIfLoggedIn();

  return (
    <HvqAuthLayout>
      <h1 className="mt-5 mb-6 text-center text-2xl font-bold text-white">
        Iniciar sesión
      </h1>
      <LoginFormES />
    </HvqAuthLayout>
  );
}
