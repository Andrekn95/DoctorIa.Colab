import { useNavigate } from "react-router";
import { ChevronDown, LogOut, User } from "lucide-react";
import { useState } from "react";
import { logout } from "wasp/client/auth";
import { Link as WaspRouterLink } from "wasp/client/router";
import { type User as UserEntity } from "wasp/entities";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../client/components/ui/dropdown-menu";
import { cn } from "../client/utils";
import { userMenuItems } from "./constants";
import { clearPrivacyAccepted } from "../shared/hooks/usePrivacyNotice";

export function UserDropdown({
  user,
  triggerClassName,
}: {
  user: Partial<UserEntity>;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "text-foreground hover:text-primary flex items-center transition-colors duration-300 ease-in-out",
            triggerClassName,
          )}
        >
          <span className="mr-2 hidden text-right text-sm font-medium lg:block">
            {user.fullName || user.username}
          </span>
          <User className="size-5" />
          <ChevronDown className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {userMenuItems.map((item) => {
          if (item.isAuthRequired && !user) return null;
          if (item.isAdminOnly && (!user || !user.isAdmin)) return null;

          return (
            <DropdownMenuItem key={item.name} asChild>
              <WaspRouterLink
                to={item.to}
                onClick={() => {
                  setOpen(false);
                }}
                className="flex w-full cursor-pointer items-center gap-3"
              >
                <item.icon size="1.1rem" />
                {item.name}
              </WaspRouterLink>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuItem
          onSelect={() => {
            clearPrivacyAccepted();
            logout();
            navigate("/", { replace: true });
          }}
          className="flex w-full cursor-pointer items-center gap-3"
        >
          <LogOut size="1.1rem" />
          Log Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}