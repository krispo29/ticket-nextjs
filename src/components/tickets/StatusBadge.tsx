// components/tickets/StatusBadge.tsx
import { cn } from "@/lib/utils"
import {
  Circle,
  Loader2,
  PauseCircle,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Zap,
  Minus,
  ArrowUp,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

export type TicketStatus =
  | "open"
  | "in_progress"
  | "on_hold"
  | "in_review"
  | "resolved"
  | "closed"

export type TicketPriority = "low" | "medium" | "high" | "urgent"

export type TicketCategory =
  | "bug"
  | "feature"
  | "question"
  | "billing"
  | "other"

export type BadgeSize = "xs" | "sm" | "md"
export type BadgeVariant = "default" | "pill" | "dot-only" | "outline"

// ─── Status Config ────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  TicketStatus,
  {
    label: string
    icon: React.ElementType
    dot: string
    bg: string
    text: string
    border: string
    iconSpin?: boolean
  }
> = {
  open: {
    label: "Open",
    icon: Circle,
    dot: "bg-slate-400",
    bg: "bg-slate-100 dark:bg-slate-800/60",
    text: "text-slate-700 dark:text-slate-300",
    border: "border-slate-200 dark:border-slate-700",
  },
  in_progress: {
    label: "In progress",
    icon: Loader2,
    dot: "bg-blue-500",
    bg: "bg-blue-50 dark:bg-blue-950/50",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800",
    iconSpin: true,
  },
  on_hold: {
    label: "On hold",
    icon: PauseCircle,
    dot: "bg-amber-500",
    bg: "bg-amber-50 dark:bg-amber-950/50",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800",
  },
  in_review: {
    label: "In review",
    icon: Eye,
    dot: "bg-violet-500",
    bg: "bg-violet-50 dark:bg-violet-950/50",
    text: "text-violet-700 dark:text-violet-300",
    border: "border-violet-200 dark:border-violet-800",
  },
  resolved: {
    label: "Resolved",
    icon: CheckCircle2,
    dot: "bg-emerald-500",
    bg: "bg-emerald-50 dark:bg-emerald-950/50",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800",
  },
  closed: {
    label: "Closed",
    icon: XCircle,
    dot: "bg-zinc-400",
    bg: "bg-zinc-100 dark:bg-zinc-800/60",
    text: "text-zinc-500 dark:text-zinc-400",
    border: "border-zinc-200 dark:border-zinc-700",
  },
}

// ─── Priority Config ──────────────────────────────────────────────────────────

const PRIORITY_CONFIG: Record<
  TicketPriority,
  {
    label: string
    icon: React.ElementType
    dot: string
    bg: string
    text: string
    border: string
  }
> = {
  low: {
    label: "Low",
    icon: Minus,
    dot: "bg-slate-400",
    bg: "bg-slate-100 dark:bg-slate-800/60",
    text: "text-slate-600 dark:text-slate-400",
    border: "border-slate-200 dark:border-slate-700",
  },
  medium: {
    label: "Medium",
    icon: ArrowUp,
    dot: "bg-sky-500",
    bg: "bg-sky-50 dark:bg-sky-950/50",
    text: "text-sky-700 dark:text-sky-300",
    border: "border-sky-200 dark:border-sky-800",
  },
  high: {
    label: "High",
    icon: AlertTriangle,
    dot: "bg-amber-500",
    bg: "bg-amber-50 dark:bg-amber-950/50",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800",
  },
  urgent: {
    label: "Urgent",
    icon: Zap,
    dot: "bg-red-500",
    bg: "bg-red-50 dark:bg-red-950/50",
    text: "text-red-700 dark:text-red-300",
    border: "border-red-200 dark:border-red-800",
  },
}

// ─── Category Config ──────────────────────────────────────────────────────────

const CATEGORY_EMOJI: Record<TicketCategory, string> = {
  bug: "🐛",
  feature: "✨",
  question: "❓",
  billing: "💳",
  other: "📋",
}

// ─── Size Config ──────────────────────────────────────────────────────────────

const SIZE_CONFIG: Record<BadgeSize, { badge: string; icon: string; dot: string; text: string }> = {
  xs: { badge: "px-1.5 py-0.5 gap-1", icon: "h-2.5 w-2.5", dot: "h-1.5 w-1.5", text: "text-[10px] font-medium leading-none" },
  sm: { badge: "px-2 py-1 gap-1.5", icon: "h-3 w-3", dot: "h-1.5 w-1.5", text: "text-xs font-medium" },
  md: { badge: "px-2.5 py-1.5 gap-2", icon: "h-3.5 w-3.5", dot: "h-2 w-2", text: "text-sm font-medium" },
}

// ─── StatusBadge ──────────────────────────────────────────────────────────────

interface StatusBadgeProps {
  status: TicketStatus
  size?: BadgeSize
  variant?: BadgeVariant
  showIcon?: boolean
  className?: string
}

export function StatusBadge({
  status,
  size = "sm",
  variant = "default",
  showIcon = false,
  className,
}: StatusBadgeProps) {
  const cfg = STATUS_CONFIG[status]
  const sz = SIZE_CONFIG[size]
  const Icon = cfg.icon

  if (variant === "dot-only") {
    return (
      <span
        className={cn("inline-block rounded-full flex-shrink-0", sz.dot, cfg.dot, className)}
        title={cfg.label}
      />
    )
  }

  if (variant === "outline") {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-full border",
          sz.badge,
          sz.text,
          cfg.text,
          cfg.border,
          "bg-transparent",
          className
        )}
      >
        <span className={cn("rounded-full flex-shrink-0", sz.dot, cfg.dot)} />
        {cfg.label}
      </span>
    )
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border",
        variant === "pill" ? "rounded-full" : "rounded-md",
        sz.badge,
        sz.text,
        cfg.bg,
        cfg.text,
        cfg.border,
        className
      )}
    >
      {showIcon ? (
        <Icon
          className={cn(sz.icon, "flex-shrink-0", cfg.iconSpin && "animate-spin")}
        />
      ) : (
        <span className={cn("rounded-full flex-shrink-0", sz.dot, cfg.dot)} />
      )}
      {cfg.label}
    </span>
  )
}

// ─── PriorityBadge ────────────────────────────────────────────────────────────

interface PriorityBadgeProps {
  priority: TicketPriority
  size?: BadgeSize
  variant?: BadgeVariant
  showIcon?: boolean
  className?: string
}

export function PriorityBadge({
  priority,
  size = "sm",
  variant = "default",
  showIcon = false,
  className,
}: PriorityBadgeProps) {
  const cfg = PRIORITY_CONFIG[priority]
  const sz = SIZE_CONFIG[size]
  const Icon = cfg.icon

  if (variant === "dot-only") {
    return (
      <span
        className={cn("inline-block rounded-full flex-shrink-0", sz.dot, cfg.dot, className)}
        title={cfg.label}
      />
    )
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border",
        sz.badge,
        sz.text,
        cfg.bg,
        cfg.text,
        cfg.border,
        className
      )}
    >
      {showIcon ? (
        <Icon className={cn(sz.icon, "flex-shrink-0")} />
      ) : (
        <span className={cn("rounded-full flex-shrink-0", sz.dot, cfg.dot)} />
      )}
      {cfg.label}
    </span>
  )
}

// ─── CategoryBadge ────────────────────────────────────────────────────────────

interface CategoryBadgeProps {
  category: TicketCategory
  size?: BadgeSize
  className?: string
}

export function CategoryBadge({ category, size = "sm", className }: CategoryBadgeProps) {
  const sz = SIZE_CONFIG[size]
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 text-muted-foreground",
        sz.badge,
        sz.text,
        className
      )}
    >
      <span style={{ fontSize: size === "xs" ? 9 : size === "sm" ? 11 : 13 }}>
        {CATEGORY_EMOJI[category]}
      </span>
      <span className="capitalize">{category}</span>
    </span>
  )
}

// ─── Re-exports for convenience ───────────────────────────────────────────────

export { STATUS_CONFIG, PRIORITY_CONFIG, CATEGORY_EMOJI }
