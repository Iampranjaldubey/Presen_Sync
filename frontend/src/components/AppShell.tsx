import {
  BookOpen,
  LayoutGrid,
  LogOut,
  Megaphone,
  Monitor,
  Moon,
  ScanLine,
  ScrollText,
  Settings,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { useAuth, useMe } from "../lib/auth";
import { setTheme, useTheme, type Theme } from "../lib/theme";
import type { Role } from "../lib/types";
import { Logo } from "./Logo";
import { Avatar } from "./ui";
import { cx } from "../lib/cx";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const nav: Record<Role, NavItem[]> = {
  student: [
    { to: "/student", label: "Today", icon: LayoutGrid, end: true },
    { to: "/student/check-in", label: "Check in", icon: ScanLine },
    { to: "/student/courses", label: "Courses", icon: BookOpen },
    { to: "/announcements", label: "Announcements", icon: Megaphone },
  ],
  teacher: [
    { to: "/teacher", label: "Today", icon: LayoutGrid, end: true },
    { to: "/teacher/courses", label: "Courses", icon: BookOpen },
    { to: "/announcements", label: "Announcements", icon: Megaphone },
  ],
  admin: [
    { to: "/admin", label: "Overview", icon: LayoutGrid, end: true },
    { to: "/admin/users", label: "People", icon: Users },
    { to: "/teacher/courses", label: "Courses", icon: BookOpen },
    { to: "/admin/audit", label: "Audit log", icon: ScrollText },
    { to: "/announcements", label: "Announcements", icon: Megaphone },
  ],
};

const roleLabel: Record<Role, string> = { student: "Student", teacher: "Teacher", admin: "Admin" };

function ThemeSwitch() {
  const theme = useTheme();
  const options: { value: Theme; icon: LucideIcon; label: string }[] = [
    { value: "light", icon: Sun, label: "Light" },
    { value: "dark", icon: Moon, label: "Dark" },
    { value: "system", icon: Monitor, label: "System" },
  ];
  return (
    <fieldset className="flex rounded-lg bg-raised p-0.5">
      <legend className="sr-only">Theme</legend>
      {options.map((o) => (
        <button
          key={o.value}
          aria-pressed={theme === o.value}
          aria-label={o.label}
          title={o.label}
          onClick={() => setTheme(o.value)}
          className={cx(
            "flex h-7 flex-1 items-center justify-center rounded-md transition-colors duration-150",
            theme === o.value ? "bg-card text-fg shadow-card" : "text-fg-3 hover:text-fg",
          )}
        >
          <o.icon className="size-4" strokeWidth={1.5} />
        </button>
      ))}
    </fieldset>
  );
}

function SideNavLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cx(
          "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150",
          isActive ? "bg-raised text-fg font-medium" : "text-fg-2 hover:bg-raised hover:text-fg",
        )
      }
    >
      <item.icon className="size-[18px] shrink-0" strokeWidth={1.5} aria-hidden />
      {item.label}
    </NavLink>
  );
}

export function AppShell() {
  const user = useMe();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const items = nav[user.role];

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-dvh md:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-sunken md:flex">
        <div className="flex h-16 items-center px-5">
          <Logo />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-3 pt-2" aria-label="Main">
          {items.map((item) => (
            <SideNavLink key={item.to} item={item} />
          ))}
        </nav>
        <div className="flex flex-col gap-3 border-t border-line p-3">
          <ThemeSwitch />
          <div className="flex items-center gap-2.5 px-1">
            <Avatar name={user.full_name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-fg">{user.full_name}</p>
              <p className="truncate text-xs text-fg-3">{roleLabel[user.role]}</p>
            </div>
            <NavLink
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) =>
                cx(
                  "flex size-8 items-center justify-center rounded-lg transition-colors duration-150",
                  isActive ? "bg-raised text-fg" : "text-fg-3 hover:bg-raised hover:text-fg",
                )
              }
            >
              <Settings className="size-[18px]" strokeWidth={1.5} />
            </NavLink>
            <button
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
              className="flex size-8 items-center justify-center rounded-lg text-fg-3 transition-colors duration-150 hover:bg-raised hover:text-fg"
            >
              <LogOut className="size-[18px]" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-page/90 px-4 backdrop-blur md:hidden">
        <Logo />
        <NavLink to="/settings" aria-label="Settings" className="rounded-full">
          <Avatar name={user.full_name} />
        </NavLink>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-4 pt-6 pb-28 sm:px-6 md:px-8 md:pt-8 md:pb-12">
        <Outlet />
      </main>

      {/* Mobile tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="flex">
          {items.slice(0, 4).map((item) => (
            <li key={item.to} className="flex-1">
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cx(
                    "flex h-14 flex-col items-center justify-center gap-1 text-[11px] transition-colors duration-150",
                    isActive ? "text-fg font-medium" : "text-fg-3",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon
                      className={cx("size-5", isActive && item.icon === ScanLine && "text-accent")}
                      strokeWidth={1.5}
                      aria-hidden
                    />
                    {item.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
