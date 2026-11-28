import { Link, useLocation } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRole } from "../../hooks/useRole";

import { cn } from "../../utils";
import { Button } from "../ui/button";
import {
  getNavGroupsForRole,
  isClinicalNavItemActive,
} from "./nav-items";

interface SidebarContentProps {
  onNavigate?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  isMobile?: boolean;
}

export function SidebarContent({
  onNavigate,
  isExpanded = true,
  onToggleExpand,
  isMobile = false,
}: SidebarContentProps) {
  const location = useLocation();
  const { user, role } = useRole();
  const navGroups = getNavGroupsForRole(role);

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-gradient-to-b from-[#8e183e] via-[#7a1234] to-[#590a24] text-white">

      <div
        className={cn(
          "relative flex h-14 shrink-0 items-center border-b-2 border-white/40 px-4",
          isExpanded || isMobile ? "justify-between" : "group justify-center",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "shrink-0 rounded-lg bg-white py-1 shadow-sm",
              isExpanded || isMobile ? "px-1.5" : "px-1",
            )}
          >
            <img
              src="/Logo2.png"
              alt="Hospital Vozandes Quito"
              className={cn(
                "shrink-0 object-cover",
                isExpanded || isMobile ? "h-8 w-12" : "h-7 w-10",
              )}
            />
          </div>
          {(isExpanded || isMobile) && (
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-bold tracking-tight text-white">
                Hospital Vozandes
              </span>
              <span className="text-xs font-medium text-white/85">
                Quito
              </span>
            </div>
          )}
        </div>

        {/* Botón toggle expandir/colapsar (solo visible en desktop) */}
        {!isMobile && onToggleExpand && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleExpand}
            className={cn(
              "size-7 text-white/80 transition-all hover:bg-white/10 hover:text-white",
              !isExpanded &&
                "absolute right-1.5 top-1/2 size-6 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
            )}
            title={isExpanded ? "Colapsar menú" : "Expandir menú"}
          >
            {isExpanded ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}
          </Button>
        )}
      </div>

      {/* Navegación */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(isExpanded || isMobile) && (
              <p className="mono-label text-white/60 px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = isClinicalNavItemActive(location.pathname, item.to);
                return (
                  <li key={item.name}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      title={!isExpanded && !isMobile ? item.name : undefined}
                      className={cn(
                        "group relative flex items-center rounded-xl border-l-4 text-sm font-medium transition-all duration-200",
                        isExpanded || isMobile
                          ? "gap-3 px-3 py-2.5"
                          : "justify-center p-2.5",
                        active
                          ? "border-white bg-white/15 font-semibold text-white"
                          : "border-transparent text-white/85 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <item.icon className="size-5 shrink-0 transition-transform group-hover:scale-105" aria-hidden />
                      {(isExpanded || isMobile) && (
                        <span className="truncate">{item.name}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Perfil del profesional */}
      {user && (
        <div className="shrink-0 border-t-2 border-white/40 p-3">
          <div
            className={cn(
              "flex items-center rounded-xl bg-white/10 p-2 transition-all",
              isExpanded || isMobile ? "gap-3" : "justify-center",
            )}
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold uppercase text-[#8e183e] shadow-sm">
              {(user.username ?? "?").slice(0, 2)}
            </div>
            {(isExpanded || isMobile) && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {user.username}
                </p>
                <p className="mono-label truncate text-[10px] text-white/70">
                  {user.email}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface SidebarProps {
  isExpanded: boolean;
  onToggleExpand: () => void;
}

export function Sidebar({ isExpanded, onToggleExpand }: SidebarProps) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden border-r border-[#590a24] shadow-xl lg:block transition-all duration-300 ease-in-out",
        isExpanded ? "w-60" : "w-20",
      )}
    >
      <SidebarContent isExpanded={isExpanded} onToggleExpand={onToggleExpand} />
    </aside>
  );
}
