// components/dashboard/DashboardClient.tsx
"use client"

import { useMemo } from "react"
import Link from "next/link"
import { formatDistanceToNow } from "date-fns"
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  Cell,
} from "recharts"
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  Loader2,
  PauseCircle,
  Plus,
  TrendingUp,
  XCircle,
  Zap,
} from "lucide-react"
import { cn } from "@/lib/utils"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { StatusBadge } from "@/components/tickets/StatusBadge"

// ─── Types ────────────────────────────────────────────────────────────────────

type UserRole = "admin" | "agent" | "client"

interface SparklinePoint { date: string; count: number }
interface ActivityEntry {
  id: string
  fieldName: string
  oldValue?: string | null
  newValue?: string | null
  changedAt: Date | string
  ticket: { id: string; ticketNumber: string; title: string }
  changedBy: { id: string; name: string; image?: string | null }
}
interface AssigneeRow {
  userId: string
  name: string
  image?: string | null
  count: number
}

interface DashboardData {
  statusMap: Record<string, number>
  priorityCounts: Record<string, number>
  sparklineData: SparklinePoint[]
  trend: number | null
  thisMonthTotal: number
  avgResolutionHours: number | null
  overdueCount: number
  recentActivity: ActivityEntry[]
  assigneeBreakdown: AssigneeRow[]
}

interface DashboardClientProps {
  data: DashboardData
  userRole: UserRole
  userName: string
}

// ─── Palette ──────────────────────────────────────────────────────────────────

const STATUS_COLORS: Record<string, string> = {
  open: "#94a3b8",
  in_progress: "#3b82f6",
  on_hold: "#f59e0b",
  in_review: "#8b5cf6",
  resolved: "#10b981",
  closed: "#6b7280",
}

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "#ef4444",
  high: "#f59e0b",
  medium: "#3b82f6",
  low: "#94a3b8",
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  icon: React.ElementType
  iconColor: string
  trend?: number | null
  alert?: boolean
  href?: string
}

function StatCard({ label, value, sub, icon: Icon, iconColor, trend, alert, href }: StatCardProps) {
  const inner = (
    <Card className={cn(
      "group relative overflow-hidden transition-shadow hover:shadow-sm",
      alert && "border-red-200 dark:border-red-900"
    )}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className={cn(
              "text-3xl font-semibold tabular-nums leading-none tracking-tight",
              alert ? "text-red-600 dark:text-red-400" : "text-foreground"
            )}>
              {value}
            </p>
            {(sub || trend != null) && (
              <div className="flex items-center gap-1.5">
                {trend != null && (
                  <span className={cn(
                    "inline-flex items-center gap-0.5 text-xs font-medium",
                    trend > 0 ? "text-red-500" : "text-emerald-500"
                  )}>
                    {trend > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                    {Math.abs(trend).toFixed(0)}%
                  </span>
                )}
                {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
              </div>
            )}
          </div>
          <div className={cn("flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl", iconColor)}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  )

  if (href) {
    return <Link href={href} className="block">{inner}</Link>
  }
  return inner
}

// ─── Custom Tooltip for recharts ──────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2 shadow-md">
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{payload[0].value} tickets</p>
    </div>
  )
}

// ─── Status Donut (pure CSS) ──────────────────────────────────────────────────

function StatusBreakdown({ statusMap }: { statusMap: Record<string, number> }) {
  const statuses = [
    { key: "open", label: "Open", color: STATUS_COLORS.open },
    { key: "in_progress", label: "In progress", color: STATUS_COLORS.in_progress },
    { key: "on_hold", label: "On hold", color: STATUS_COLORS.on_hold },
    { key: "in_review", label: "In review", color: STATUS_COLORS.in_review },
    { key: "resolved", label: "Resolved", color: STATUS_COLORS.resolved },
    { key: "closed", label: "Closed", color: STATUS_COLORS.closed },
  ]
  const total = Object.values(statusMap).reduce((a, b) => a + b, 0)

  return (
    <div className="space-y-2.5">
      {statuses.map(({ key, label, color }) => {
        const n = statusMap[key] ?? 0
        const pct = total > 0 ? (n / total) * 100 : 0
        return (
          <div key={key} className="flex items-center gap-3">
            <div className="w-20 flex-shrink-0">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, backgroundColor: color }}
                />
              </div>
            </div>
            <Link
              href={`/tickets?status=${key}`}
              className="flex flex-1 items-center justify-between text-sm hover:text-primary"
            >
              <span className="text-muted-foreground">{label}</span>
              <span className="tabular-nums font-medium text-foreground">{n}</span>
            </Link>
          </div>
        )
      })}
    </div>
  )
}

// ─── Activity Feed ────────────────────────────────────────────────────────────

const FIELD_LABELS: Record<string, string> = {
  status: "changed status",
  priority: "changed priority",
  assignee: "updated assignee",
  title: "updated title",
  description: "updated description",
  dueDate: "updated due date",
}

function ActivityFeed({ activity }: { activity: ActivityEntry[] }) {
  if (activity.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">No recent activity.</p>
    )
  }

  return (
    <div className="space-y-0 divide-y divide-border">
      {activity.map((entry) => {
        const initials = entry.changedBy.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
        return (
          <div key={entry.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <Avatar className="h-7 w-7 flex-shrink-0 text-[10px]">
              <AvatarImage src={entry.changedBy.image ?? undefined} />
              <AvatarFallback className="font-medium">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug">
                <span className="font-medium text-foreground">{entry.changedBy.name}</span>
                {" "}
                <span className="text-muted-foreground">
                  {FIELD_LABELS[entry.fieldName] ?? `updated ${entry.fieldName}`}
                </span>
                {" on "}
                <Link
                  href={`/tickets/${entry.ticket.id}`}
                  className="font-medium text-foreground hover:text-primary hover:underline"
                >
                  {entry.ticket.ticketNumber}
                </Link>
              </p>
              {entry.fieldName === "status" && entry.newValue && (
                <div className="mt-1">
                  <StatusBadge status={entry.newValue as any} size="xs" />
                </div>
              )}
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(entry.changedAt), { addSuffix: true })}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Assignee Load ────────────────────────────────────────────────────────────

function AssigneeLoad({ rows }: { rows: AssigneeRow[] }) {
  const max = Math.max(...rows.map((r) => r.count), 1)

  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No agents found.</p>
  }

  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const initials = row.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
        const pct = (row.count / max) * 100
        const loadColor =
          pct > 80 ? "bg-red-500" : pct > 50 ? "bg-amber-500" : "bg-emerald-500"
        return (
          <div key={row.userId} className="flex items-center gap-3">
            <Avatar className="h-7 w-7 flex-shrink-0 text-[10px]">
              <AvatarImage src={row.image ?? undefined} />
              <AvatarFallback className="font-medium">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-foreground">{row.name}</span>
                <span className="flex-shrink-0 tabular-nums text-xs text-muted-foreground">
                  {row.count} open
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full transition-all duration-700", loadColor)}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Main DashboardClient ─────────────────────────────────────────────────────

export function DashboardClient({ data, userRole, userName }: DashboardClientProps) {
  const {
    statusMap,
    priorityCounts,
    sparklineData,
    trend,
    thisMonthTotal,
    avgResolutionHours,
    overdueCount,
    recentActivity,
    assigneeBreakdown,
  } = data

  const isAgent = userRole !== "client"

  const openCount = (statusMap.open ?? 0) + (statusMap.in_progress ?? 0) + (statusMap.on_hold ?? 0) + (statusMap.in_review ?? 0)
  const resolvedCount = statusMap.resolved ?? 0

  const avgResolutionLabel = useMemo(() => {
    if (avgResolutionHours == null) return "—"
    if (avgResolutionHours < 1) return `${Math.round(avgResolutionHours * 60)}m`
    if (avgResolutionHours < 24) return `${Math.round(avgResolutionHours)}h`
    return `${(avgResolutionHours / 24).toFixed(1)}d`
  }, [avgResolutionHours])

  // Priority bar chart data
  const priorityChartData = [
    { name: "Urgent", count: priorityCounts.urgent ?? 0, color: PRIORITY_COLORS.urgent },
    { name: "High", count: priorityCounts.high ?? 0, color: PRIORITY_COLORS.high },
    { name: "Medium", count: priorityCounts.medium ?? 0, color: PRIORITY_COLORS.medium },
    { name: "Low", count: priorityCounts.low ?? 0, color: PRIORITY_COLORS.low },
  ]

  const greeting = useMemo(() => {
    const h = new Date().getHours()
    if (h < 12) return "Good morning"
    if (h < 17) return "Good afternoon"
    return "Good evening"
  }, [])

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">

        {/* Header */}
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {greeting}, {userName.split(" ")[0]} 👋
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Here's what's happening across your tickets.
            </p>
          </div>
          <Button asChild>
            <Link href="/tickets/new">
              <Plus className="mr-1.5 h-4 w-4" />
              New ticket
            </Link>
          </Button>
        </div>

        {/* KPI cards */}
        <div className={cn(
          "mb-6 grid gap-4",
          isAgent ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"
        )}>
          <StatCard
            label="Open tickets"
            value={openCount}
            icon={Circle}
            iconColor="bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400"
            href="/tickets?status=open"
          />
          <StatCard
            label="Resolved this month"
            value={resolvedCount}
            sub="vs prior 30 days"
            trend={trend}
            icon={CheckCircle2}
            iconColor="bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
            href="/tickets?status=resolved"
          />
          {isAgent && (
            <StatCard
              label="Avg resolution time"
              value={avgResolutionLabel}
              sub="last 30 days"
              icon={Clock}
              iconColor="bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400"
            />
          )}
          <StatCard
            label="Overdue"
            value={overdueCount}
            sub="past due date"
            icon={AlertTriangle}
            iconColor={
              overdueCount > 0
                ? "bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            }
            alert={overdueCount > 0}
            href="/tickets?overdue=true"
          />
        </div>

        {/* Charts row */}
        <div className="mb-6 grid gap-4 lg:grid-cols-3">

          {/* Sparkline area chart — takes 2 cols */}
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Tickets created — last 7 days</CardTitle>
              <span className="text-xs text-muted-foreground tabular-nums">
                {thisMonthTotal} this month
              </span>
            </CardHeader>
            <CardContent className="pb-4 pt-0">
              <ResponsiveContainer width="100%" height={140}>
                <AreaChart data={sparklineData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <ReTooltip content={<ChartTooltip />} cursor={{ stroke: "var(--border)", strokeWidth: 1 }} />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    fill="url(#areaGrad)"
                    dot={false}
                    activeDot={{ r: 4, fill: "#3b82f6", strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Priority distribution bar chart */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Open by priority</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 pt-0">
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={priorityChartData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }} barSize={28}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <ReTooltip content={<ChartTooltip />} cursor={{ fill: "var(--muted)", opacity: 0.5 }} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {priorityChartData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Bottom row */}
        <div className={cn("grid gap-4", isAgent ? "lg:grid-cols-3" : "lg:grid-cols-2")}>

          {/* Status breakdown */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-sm font-medium">Status breakdown</CardTitle>
              <Link
                href="/tickets"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              <StatusBreakdown statusMap={statusMap} />
            </CardContent>
          </Card>

          {/* Recent activity — agents/admins */}
          {isAgent && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Recent activity</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <ActivityFeed activity={recentActivity} />
              </CardContent>
            </Card>
          )}

          {/* Agent load — admins only */}
          {userRole === "admin" ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Agent workload</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <AssigneeLoad rows={assigneeBreakdown} />
              </CardContent>
            </Card>
          ) : !isAgent ? (
            /* Quick links for clients */
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Quick actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {[
                  { label: "Submit a new ticket", href: "/tickets/new", icon: Plus },
                  { label: "View my open tickets", href: "/tickets?status=open", icon: Circle },
                  { label: "Check resolved tickets", href: "/tickets?status=resolved", icon: CheckCircle2 },
                ].map(({ label, href, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex items-center gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted/50"
                  >
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    {label}
                    <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground/50" />
                  </Link>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  )
}
