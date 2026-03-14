// components/shared/NotificationBell.tsx
"use client"

import { useState, useTransition, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import { formatDistanceToNow } from "date-fns"
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CircleDot,
  MessageSquare,
  TicketCheck,
  UserCheck,
  X,
  Zap,
} from "lucide-react"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { markNotificationsRead } from "@/actions/comment.actions"

// ─── Types ────────────────────────────────────────────────────────────────────

type NotificationType =
  | "ticket_created"
  | "ticket_assigned"
  | "ticket_status_changed"
  | "ticket_comment_added"
  | "ticket_resolved"
  | "ticket_due_soon"

interface Notification {
  id: string
  type: NotificationType
  title: string
  body?: string | null
  isRead: boolean
  ticketId?: string | null
  createdAt: Date | string
}

interface NotificationBellProps {
  initialNotifications: Notification[]
  initialUnreadCount: number
}

// ─── Icon + colour per type ───────────────────────────────────────────────────

const TYPE_CONFIG: Record<
  NotificationType,
  { icon: React.ElementType; bg: string; text: string }
> = {
  ticket_created: {
    icon: CircleDot,
    bg: "bg-blue-100 dark:bg-blue-950",
    text: "text-blue-600 dark:text-blue-400",
  },
  ticket_assigned: {
    icon: UserCheck,
    bg: "bg-violet-100 dark:bg-violet-950",
    text: "text-violet-600 dark:text-violet-400",
  },
  ticket_status_changed: {
    icon: TicketCheck,
    bg: "bg-amber-100 dark:bg-amber-950",
    text: "text-amber-600 dark:text-amber-400",
  },
  ticket_comment_added: {
    icon: MessageSquare,
    bg: "bg-slate-100 dark:bg-slate-800",
    text: "text-slate-600 dark:text-slate-400",
  },
  ticket_resolved: {
    icon: Check,
    bg: "bg-emerald-100 dark:bg-emerald-950",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  ticket_due_soon: {
    icon: AlertTriangle,
    bg: "bg-red-100 dark:bg-red-950",
    text: "text-red-600 dark:text-red-400",
  },
}

// ─── Single notification row ──────────────────────────────────────────────────

function NotificationRow({
  notification,
  onRead,
}: {
  notification: Notification
  onRead: (id: string) => void
}) {
  const cfg = TYPE_CONFIG[notification.type]
  const Icon = cfg.icon
  const href = notification.ticketId ? `/tickets/${notification.ticketId}` : "#"

  return (
    <div
      className={cn(
        "group relative flex gap-3 px-4 py-3 transition-colors hover:bg-muted/40",
        !notification.isRead && "bg-primary/[0.03]"
      )}
    >
      {/* Unread dot */}
      {!notification.isRead && (
        <span className="absolute left-1.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-primary" />
      )}

      {/* Icon */}
      <div
        className={cn(
          "mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full",
          cfg.bg
        )}
      >
        <Icon className={cn("h-4 w-4", cfg.text)} />
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <Link href={href} className="block" onClick={() => !notification.isRead && onRead(notification.id)}>
          <p
            className={cn(
              "text-sm leading-snug",
              notification.isRead ? "text-muted-foreground" : "font-medium text-foreground"
            )}
          >
            {notification.title}
          </p>
          {notification.body && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {notification.body}
            </p>
          )}
          <p className="mt-1 text-[10px] text-muted-foreground/60">
            {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
          </p>
        </Link>
      </div>

      {/* Mark read button (only on unread) */}
      {!notification.isRead && (
        <button
          className="ml-1 flex-shrink-0 self-start rounded p-1 text-muted-foreground/50 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation()
            onRead(notification.id)
          }}
          title="Mark as read"
        >
          <Check className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}

// ─── Skeleton loader ──────────────────────────────────────────────────────────

function NotificationSkeleton() {
  return (
    <div className="flex gap-3 px-4 py-3">
      <Skeleton className="mt-0.5 h-8 w-8 flex-shrink-0 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-3.5 w-4/5 rounded" />
        <Skeleton className="h-3 w-2/3 rounded" />
        <Skeleton className="h-2.5 w-1/3 rounded" />
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function NotificationBell({
  initialNotifications,
  initialUnreadCount,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState(initialNotifications)
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount)
  const [isPending, startTransition] = useTransition()
  const [isLoading, setIsLoading] = useState(false)
  const [filter, setFilter] = useState<"all" | "unread">("all")
  const pollRef = useRef<ReturnType<typeof setInterval>>(null)

  // ─── Optimistic mark read ───────────────────────────────────────────────────

  const markRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => n.id === id ? { ...n, isRead: true } : n)
    )
    setUnreadCount((c) => Math.max(0, c - 1))

    startTransition(async () => {
      await markNotificationsRead([id])
    })
  }, [])

  const markAllRead = useCallback(() => {
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id)
    if (unreadIds.length === 0) return
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    setUnreadCount(0)
    startTransition(async () => {
      await markNotificationsRead(unreadIds)
    })
  }, [notifications])

  // ─── Poll for new notifications every 30s while panel is open ──────────────
  // (Replace with Pusher/Ably for real-time)

  useEffect(() => {
    if (!open) {
      if (pollRef.current) clearInterval(pollRef.current)
      return
    }
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch("/api/notifications?limit=20")
        if (res.ok) {
          const data = await res.json()
          setNotifications(data.notifications)
          setUnreadCount(data.unreadCount)
        }
      } catch {
        // silent
      }
    }, 30_000)
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [open])

  // ─── Filtered list ──────────────────────────────────────────────────────────

  const displayed = filter === "unread"
    ? notifications.filter((n) => !n.isRead)
    : notifications

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9"
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        >
          <Bell className={cn("h-4.5 w-4.5", unreadCount > 0 && "text-foreground")} />
          {unreadCount > 0 && (
            <span
              className={cn(
                "absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums",
                "bg-red-500 text-white",
                unreadCount > 9 && "right-0.5"
              )}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[360px] p-0 shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground tabular-nums">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                onClick={markAllRead}
                disabled={isPending}
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </Button>
            )}
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex border-b border-border">
          {(["all", "unread"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "flex-1 py-2 text-xs font-medium capitalize transition-colors",
                filter === f
                  ? "border-b-2 border-foreground text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {f}
              {f === "unread" && unreadCount > 0 && (
                <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* List */}
        <ScrollArea className="max-h-[420px]">
          {isLoading ? (
            <div className="divide-y divide-border">
              {Array.from({ length: 4 }).map((_, i) => (
                <NotificationSkeleton key={i} />
              ))}
            </div>
          ) : displayed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Bell className="h-5 w-5 text-muted-foreground/50" />
              </div>
              <p className="text-sm font-medium text-foreground">
                {filter === "unread" ? "All caught up!" : "No notifications yet"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {filter === "unread"
                  ? "You have no unread notifications."
                  : "We'll notify you when something happens."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {displayed.map((n) => (
                <NotificationRow key={n.id} notification={n} onRead={markRead} />
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        {notifications.length > 0 && (
          <>
            <Separator />
            <div className="px-4 py-2.5">
              <Link
                href="/notifications"
                className="block text-center text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setOpen(false)}
              >
                View all notifications →
              </Link>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// app/api/notifications/route.ts
// ─────────────────────────────────────────────────────────────────────────────
/*
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { notifications } from "@/lib/db/schema"
import { and, count, desc, eq } from "drizzle-orm"
import { headers } from "next/headers"

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const limit = Number(req.nextUrl.searchParams.get("limit") ?? "20")

  const [rows, [{ unreadCount }]] = await Promise.all([
    db.query.notifications.findMany({
      where: eq(notifications.userId, session.user.id),
      orderBy: [desc(notifications.createdAt)],
      limit,
      with: { ticket: { columns: { id: true, ticketNumber: true } } },
    }),
    db
      .select({ unreadCount: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, session.user.id), eq(notifications.isRead, false))),
  ])

  return NextResponse.json({ notifications: rows, unreadCount })
}
*/

// ─────────────────────────────────────────────────────────────────────────────
// Usage in app layout — fetch initial data server-side
// ─────────────────────────────────────────────────────────────────────────────
/*
// app/(dashboard)/layout.tsx
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { notifications } from "@/lib/db/schema"
import { and, count, desc, eq } from "drizzle-orm"
import { NotificationBell } from "@/components/shared/NotificationBell"
import { headers } from "next/headers"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() })

  const [initialNotifs, [{ unreadCount }]] = await Promise.all([
    db.query.notifications.findMany({
      where: eq(notifications.userId, session!.user.id),
      orderBy: [desc(notifications.createdAt)],
      limit: 20,
    }),
    db
      .select({ unreadCount: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, session!.user.id), eq(notifications.isRead, false))),
  ])

  return (
    <div>
      <header>
        <NotificationBell
          initialNotifications={initialNotifs}
          initialUnreadCount={unreadCount}
        />
      </header>
      {children}
    </div>
  )
}
*/
