// components/layout/DashboardShell.tsx
"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  Ticket,
  Users,
  X,
  Building2,
} from "lucide-react"
import { useTheme } from "next-themes"
import { cn } from "@/lib/utils"
import { authClient } from "@/lib/auth/client"
import { useRouter } from "next/navigation"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { NotificationBell } from "@/components/shared/NotificationBell"
import type { Notification } from "@/lib/db/schema"

// ─── Types ────────────────────────────────────────────────────────────────────

type UserRole = "admin" | "agent" | "client"

interface ShellUser {
  id: string
  name: string
  email: string
  image: string | null
  role: UserRole
}

interface ShellOrg {
  name: string
  logoUrl: string | null
  plan: string
}

interface DashboardShellProps {
  user: ShellUser
  org: ShellOrg
  initialNotifications: Notification[]
  initialUnreadCount: number
  children: React.ReactNode
}

// ─── Nav items ────────────────────────────────────────────────────────────────

const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    roles: ["admin", "agent", "client"],
    exact: true,
  },
  {
    label: "Tickets",
    href: "/tickets",
    icon: Ticket,
    roles: ["admin", "agent", "client"],
    exact: false,
  },
  {
    label: "Projects",
    href: "/projects",
    icon: FolderKanban,
    roles: ["admin", "agent"],
    exact: false,
  },
  {
    label: "Team",
    href: "/team",
    icon: Users,
    roles: ["admin"],
    exact: false,
  },
  {
    label: "Reports",
    href: "/reports",
    icon: BarChart3,
    roles: ["admin"],
    exact: false,
  },
] as const

// ─── Role badge colours ───────────────────────────────────────────────────────

const ROLE_STYLE: Record<UserRole, string> = {
  admin:  "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  agent:  "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  client: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
}

// ─── Sidebar nav link ─────────────────────────────────────────────────────────

function NavLink({
  item,
  pathname,
  onClick,
}: {
  item: (typeof NAV_ITEMS)[number]
  pathname: string
  onClick?: () => void
}) {
  const active = item.exact
    ? pathname === item.href
    : pathname.startsWith(item.href)

  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
        active
          ? "bg-primary text-primary-foreground font-medium shadow-sm"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      <item.icon className={cn("h-4 w-4 flex-shrink-0", active ? "opacity-100" : "opacity-70")} />
      {item.label}
    </Link>
  )
}

// ─── Sidebar content (shared between desktop + mobile) ────────────────────────

function SidebarContent({
  user,
  org,
  pathname,
  onNavigate,
}: {
  user: ShellUser
  org: ShellOrg
  pathname: string
  onNavigate?: () => void
}) {
  const visibleNav = NAV_ITEMS.filter((item) =>
    item.roles.includes(user.role as never)
  )

  return (
    <div className="flex h-full flex-col gap-2 p-3">
      {/* Org header */}
      <div className="mb-1 flex items-center gap-2.5 rounded-lg px-2 py-2">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-foreground text-background text-xs font-bold">
          {org.logoUrl ? (
            <img src={org.logoUrl} alt={org.name} className="h-full w-full rounded-lg object-cover" />
          ) : (
            org.name.slice(0, 2).toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{org.name}</p>
          <p className="text-[10px] capitalize text-muted-foreground">{org.plan} plan</p>
        </div>
      </div>

      <Separator className="my-1" />

      {/* Nav */}
      <nav className="flex-1 space-y-0.5">
        {visibleNav.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            pathname={pathname}
            onClick={onNavigate}
          />
        ))}
      </nav>

      <Separator className="my-1" />

      {/* Settings link */}
      <Link
        href="/settings"
        onClick={onNavigate}
        className={cn(
          "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
          pathname.startsWith("/settings")
            ? "bg-primary text-primary-foreground font-medium"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        <Settings className="h-4 w-4 opacity-70" />
        Settings
      </Link>

      {/* User info at bottom */}
      <div className="flex items-center gap-2.5 rounded-lg bg-muted/50 px-3 py-2.5">
        <Avatar className="h-8 w-8 flex-shrink-0 text-xs">
          <AvatarImage src={user.image ?? undefined} />
          <AvatarFallback className="font-medium">
            {user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-foreground">{user.name}</p>
          <p className="truncate text-[10px] text-muted-foreground">{user.email}</p>
        </div>
        <span className={cn("flex-shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium", ROLE_STYLE[user.role])}>
          {user.role}
        </span>
      </div>
    </div>
  )
}

// ─── Main Shell ───────────────────────────────────────────────────────────────

export function DashboardShell({
  user,
  org,
  initialNotifications,
  initialUnreadCount,
  children,
}: DashboardShellProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const [mobileOpen, setMobileOpen] = useState(false)

  const initials = user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)

  async function handleSignOut() {
    await authClient.signOut()
    router.push("/login")
    router.refresh()
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">

      {/* ── Desktop sidebar ────────────────────────────────────────────────── */}
      <aside className="hidden w-56 flex-shrink-0 border-r border-border lg:flex lg:flex-col">
        <SidebarContent user={user} org={org} pathname={pathname} />
      </aside>

      {/* ── Mobile sidebar (Sheet) ─────────────────────────────────────────── */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-56 p-0">
          <SidebarContent
            user={user}
            org={org}
            pathname={pathname}
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      {/* ── Main content area ──────────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">

        {/* Top bar */}
        <header className="flex h-14 flex-shrink-0 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur">
          {/* Mobile menu toggle */}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>

          {/* Breadcrumb / page title — filled by children via portal or slot */}
          <div id="topbar-title" className="hidden flex-1 lg:block" />

          {/* Right actions */}
          <div className="ml-auto flex items-center gap-1">
            {/* Theme toggle */}
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Toggle theme"
            >
              <Sun className="h-4.5 w-4.5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-4.5 w-4.5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            </Button>

            {/* Notification bell */}
            <NotificationBell
              initialNotifications={initialNotifications}
              initialUnreadCount={initialUnreadCount}
            />

            {/* User menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-9 gap-2 pl-2 pr-1">
                  <Avatar className="h-7 w-7 text-xs">
                    <AvatarImage src={user.image ?? undefined} />
                    <AvatarFallback className="font-medium">{initials}</AvatarFallback>
                  </Avatar>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="font-normal">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">{user.name}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                    <span className={cn("inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium mt-1", ROLE_STYLE[user.role])}>
                      {user.role}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings?tab=profile">
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={handleSignOut}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
