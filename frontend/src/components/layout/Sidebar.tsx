import { Link, useRouterState } from "@tanstack/react-router";
import {
  Briefcase,
  Building2,
  Clock,
  FolderKanban,
  LayoutDashboard,
  MessageCircle,
  MessageSquare,
  UserCircle2,
  Users,
  UsersRound,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

const adminNav = [
  { to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/admin/employees", label: "Employees", icon: Users },
  { to: "/admin/projects", label: "Projects", icon: FolderKanban },
  { to: "/admin/teams", label: "Teams", icon: UsersRound },
  { to: "/admin/communication", label: "Communication", icon: MessageSquare },
];

const employeeNav = [
  { to: "/employee/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/employee/projects", label: "My Projects", icon: Briefcase },
  { to: "/employee/attendance", label: "Attendance & Leaves", icon: Clock },
  { to: "/employee/team", label: "Team & Rooms", icon: UserCircle2 },
  { to: "/employee/chat", label: "Chat", icon: MessageCircle },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const nav = user?.role === "admin" ? adminNav : employeeNav;

  return (
    <aside className="flex h-full w-64 flex-col border-r border-sidebar-border bg-sidebar">
      <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-semibold text-sidebar-foreground">IKRGY EMS Portal</div>
          <div className="text-xs capitalize text-muted-foreground">{user?.role} workspace</div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {nav.map((item) => {
          const active = path === item.to;
          const Icon = item.icon;

          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-all",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-4 text-xs text-muted-foreground">v1.0 | IKRGY EMS Portal</div>
    </aside>
  );
}
