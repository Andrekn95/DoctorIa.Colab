import { Menu } from "lucide-react";
import { useLocation } from "react-router";
import { useAuth } from "wasp/client/auth";
import { UserDropdown } from "../../../user/UserDropdown";
import { Button } from "../ui/button";
import { DarkModeSwitcher } from "../DarkModeSwitcher";
import { getClinicalSectionTitle } from "./nav-items";

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const location = useLocation();
  const { data: user, isLoading } = useAuth();
  const title = getClinicalSectionTitle(location.pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b-2 border-white/40 bg-gradient-to-r from-[#8e183e] to-[#731231] px-4 text-white shadow-md sm:px-6 lg:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden text-white/90 hover:bg-white/10 hover:text-white"
        onClick={onOpenMobile}
        aria-label="Abrir menú de navegación"
      >
        <Menu className="size-5" />
      </Button>
      <h1 className="min-w-0 truncate text-lg font-bold tracking-tight text-white">
        {title}
      </h1>
      <div className="ml-auto flex items-center gap-3">
        <DarkModeSwitcher />
        {isLoading ? null : user ? (
          <UserDropdown
            user={user}
            triggerClassName="rounded-lg px-2 py-1.5 text-white/90 hover:bg-white/10 hover:text-white"
          />
        ) : null}
      </div>
    </header>
  );
}
