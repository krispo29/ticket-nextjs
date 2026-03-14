// components/tickets/KanbanBoard.tsx
"use client"

import { useState, useTransition, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { formatDistanceToNow, isPast, isToday } from "date-fns"
import {
  AlertTriangle,
  Clock,
  GripVertical,
  MessageSquare,
  Paperclip,
  Plus,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusBadge, PriorityBadge } from "@/components/tickets/StatusBadge"
import type { TicketStatus, TicketPriority, TicketCategory } from "@/components/tickets/StatusBadge"
import { updateTicketStatus } from "@/actions/ticket.actions"

// ─── Types ────────────────────────────────────────────────────────────────────

interface KanbanUser {
  id: string
  name: string
  image?: string | null
}

interface KanbanTicket {
  id: string
  ticketNumber: string
  title: string
  status: TicketStatus
  priority: TicketPriority
  category: TicketCategory
  tags: string[]
  dueDate?: Date | string | null
  createdAt: Date | string
  createdBy: KanbanUser
  assignments: { user: KanbanUser }[]
  _count?: { comments: number; attachments: number }
}

interface KanbanBoardProps {
  tickets: KanbanTicket[]
  projectId?: string
  userRole: "admin" | "agent" | "client"
}

// ─── Column definitions ───────────────────────────────────────────────────────

const COLUMNS: {
  status: TicketStatus
  label: string
  accent: string
  headerBg: string
  dropBg: string
}[] = [
  {
    status: "open",
    label: "Open",
    accent: "bg-slate-400",
    headerBg: "bg-slate-50 dark:bg-slate-900/40",
    dropBg: "bg-slate-50/80 dark:bg-slate-900/60",
  },
  {
    status: "in_progress",
    label: "In progress",
    accent: "bg-blue-500",
    headerBg: "bg-blue-50 dark:bg-blue-950/40",
    dropBg: "bg-blue-50/80 dark:bg-blue-950/60",
  },
  {
    status: "in_review",
    label: "In review",
    accent: "bg-violet-500",
    headerBg: "bg-violet-50 dark:bg-violet-950/40",
    dropBg: "bg-violet-50/80 dark:bg-violet-950/60",
  },
  {
    status: "on_hold",
    label: "On hold",
    accent: "bg-amber-500",
    headerBg: "bg-amber-50 dark:bg-amber-950/40",
    dropBg: "bg-amber-50/80 dark:bg-amber-950/60",
  },
  {
    status: "resolved",
    label: "Resolved",
    accent: "bg-emerald-500",
    headerBg: "bg-emerald-50 dark:bg-emerald-950/40",
    dropBg: "bg-emerald-50/80 dark:bg-emerald-950/60",
  },
]

// ─── Priority bar accent ──────────────────────────────────────────────────────

const PRIORITY_BAR: Record<TicketPriority, string> = {
  urgent: "bg-red-500",
  high:   "bg-amber-400",
  medium: "bg-blue-400",
  low:    "bg-slate-300 dark:bg-slate-600",
}

// ─── TicketCard ───────────────────────────────────────────────────────────────

interface TicketCardProps {
  ticket: KanbanTicket
  isDragging?: boolean
  onDragStart: (e: React.DragEvent, id: string) => void
  onDragEnd: () => void
}

function TicketCard({ ticket, isDragging, onDragStart, onDragEnd }: TicketCardProps) {
  const dueDate = ticket.dueDate ? new Date(ticket.dueDate) : null
  const isOverdue = dueDate && isPast(dueDate) && ticket.status !== "resolved" && ticket.status !== "closed"
  const isDueToday = dueDate && isToday(dueDate)

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart(e, ticket.id)}
      onDragEnd={onDragEnd}
      className={cn(
        "group relative cursor-grab rounded-xl border border-border bg-background shadow-sm transition-all duration-150",
        "hover:shadow-md hover:-translate-y-0.5 hover:border-border/80",
        "active:cursor-grabbing active:scale-[0.98] active:shadow-lg active:rotate-[0.5deg]",
        isDragging && "opacity-50 scale-95 shadow-xl rotate-1"
      )}
    >
      {/* Priority accent bar — left edge */}
      <div className={cn(
        "absolute left-0 top-3 bottom-3 w-[3px] rounded-full",
        PRIORITY_BAR[ticket.priority]
      )} />

      <div className="px-3.5 py-3 pl-5">
        {/* Top row: ticket number + grip */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-medium text-muted-foreground/70 tracking-wide">
            {ticket.ticketNumber}
          </span>
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground/30 opacity-0 transition-opacity group-hover:opacity-100" />
        </div>

        {/* Title */}
        <a
          href={`/tickets/${ticket.id}`}
          className="block"
          onClick={(e) => e.stopPropagation()}
          draggable={false}
        >
          <h3 className="mb-2.5 text-[13px] font-medium leading-snug text-foreground line-clamp-2 hover:text-primary transition-colors">
            {ticket.title}
          </h3>
        </a>

        {/* Category + priority row */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <PriorityBadge priority={ticket.priority} size="xs" />
          <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
            {ticket.category}
          </span>
          {ticket.tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              {tag}
            </span>
          ))}
          {ticket.tags.length > 2 && (
            <span className="text-[10px] text-muted-foreground">+{ticket.tags.length - 2}</span>
          )}
        </div>

        {/* Footer: due date + counts + avatars */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {/* Due date */}
            {dueDate && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                  isOverdue
                    ? "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400"
                    : isDueToday
                    ? "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400"
                    : "text-muted-foreground/70"
                )}
              >
                {(isOverdue || isDueToday) && <Clock className="h-2.5 w-2.5" />}
                {isOverdue
                  ? "Overdue"
                  : isDueToday
                  ? "Today"
                  : formatDistanceToNow(dueDate, { addSuffix: true })}
              </span>
            )}

            {/* Comment count */}
            {(ticket._count?.comments ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground/60">
                <MessageSquare className="h-2.5 w-2.5" />
                {ticket._count!.comments}
              </span>
            )}

            {/* Attachment count */}
            {(ticket._count?.attachments ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground/60">
                <Paperclip className="h-2.5 w-2.5" />
                {ticket._count!.attachments}
              </span>
            )}
          </div>

          {/* Assignee avatars */}
          <div className="flex -space-x-2">
            {ticket.assignments.length === 0 ? (
              <span className="text-[10px] text-muted-foreground/40">Unassigned</span>
            ) : (
              ticket.assignments.slice(0, 3).map(({ user }) => {
                const initials = user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
                return (
                  <TooltipProvider key={user.id}>
                    <Tooltip>
                      <TooltipTrigger>
                        <Avatar className="h-5 w-5 border border-background text-[8px]">
                          <AvatarImage src={user.image ?? undefined} />
                          <AvatarFallback className="font-medium">{initials}</AvatarFallback>
                        </Avatar>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-xs">{user.name}</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )
              })
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

// ─── KanbanColumn ─────────────────────────────────────────────────────────────

interface KanbanColumnProps {
  status: TicketStatus
  label: string
  accent: string
  headerBg: string
  dropBg: string
  tickets: KanbanTicket[]
  isOver: boolean
  canDrop: boolean
  projectId?: string
  onDragStart: (e: React.DragEvent, id: string) => void
  onDragEnd: () => void
  onDragOver: (e: React.DragEvent, status: TicketStatus) => void
  onDrop: (e: React.DragEvent, status: TicketStatus) => void
  draggingId: string | null
}

function KanbanColumn({
  status, label, accent, headerBg, dropBg,
  tickets, isOver, canDrop, projectId,
  onDragStart, onDragEnd, onDragOver, onDrop, draggingId,
}: KanbanColumnProps) {
  return (
    <div className="flex min-h-[600px] w-[280px] flex-shrink-0 flex-col rounded-2xl border border-border/60">
      {/* Column header */}
      <div className={cn("flex items-center justify-between rounded-t-2xl px-3.5 py-3", headerBg)}>
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", accent)} />
          <span className="text-xs font-semibold text-foreground">{label}</span>
          <span className="rounded-full bg-background/60 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
            {tickets.length}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-muted-foreground hover:text-foreground"
          asChild
        >
          <a href={`/tickets/new?status=${status}${projectId ? `&projectId=${projectId}` : ""}`}>
            <Plus className="h-3.5 w-3.5" />
          </a>
        </Button>
      </div>

      {/* Drop zone */}
      <div
        className={cn(
          "flex flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 transition-colors duration-150",
          isOver && canDrop && dropBg,
          isOver && canDrop && "ring-2 ring-inset ring-border/60"
        )}
        onDragOver={(e) => onDragOver(e, status)}
        onDrop={(e) => onDrop(e, status)}
      >
        {tickets.length === 0 && (
          <div
            className={cn(
              "flex h-24 items-center justify-center rounded-xl border-2 border-dashed border-border/40 text-xs text-muted-foreground/50 transition-all",
              isOver && canDrop && "border-border/80 text-muted-foreground"
            )}
          >
            {isOver && canDrop ? "Drop here" : "No tickets"}
          </div>
        )}
        {tickets.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            isDragging={draggingId === ticket.id}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          />
        ))}

        {/* Ghost drop target when column has cards */}
        {tickets.length > 0 && isOver && canDrop && (
          <div className="h-24 rounded-xl border-2 border-dashed border-border/60 bg-muted/20" />
        )}
      </div>
    </div>
  )
}

// ─── KanbanBoard ──────────────────────────────────────────────────────────────

const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  open:        ["in_progress", "on_hold", "in_review", "resolved"],
  in_progress: ["open", "on_hold", "in_review", "resolved"],
  in_review:   ["in_progress", "resolved", "on_hold"],
  on_hold:     ["open", "in_progress", "in_review"],
  resolved:    ["in_progress", "open"],
  closed:      ["open"],
}

export function KanbanBoard({ tickets: initialTickets, projectId, userRole }: KanbanBoardProps) {
  const router = useRouter()
  const [tickets, setTickets] = useState(initialTickets)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overColumn, setOverColumn] = useState<TicketStatus | null>(null)
  const [isPending, startTransition] = useTransition()
  const draggingTicketRef = useRef<KanbanTicket | null>(null)

  // Group tickets by status
  const columnTickets = useCallback(
    (status: TicketStatus) => tickets.filter((t) => t.status === status),
    [tickets]
  )

  const draggingTicket = tickets.find((t) => t.id === draggingId) ?? null
  const canDrop = overColumn !== null && draggingTicket !== null
    && overColumn !== draggingTicket.status
    && (userRole !== "client" || overColumn === "closed")
    && STATUS_TRANSITIONS[draggingTicket.status]?.includes(overColumn)

  function handleDragStart(e: React.DragEvent, id: string) {
    setDraggingId(id)
    draggingTicketRef.current = tickets.find((t) => t.id === id) ?? null
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("ticketId", id)
  }

  function handleDragEnd() {
    setDraggingId(null)
    setOverColumn(null)
    draggingTicketRef.current = null
  }

  function handleDragOver(e: React.DragEvent, status: TicketStatus) {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    setOverColumn(status)
  }

  function handleDrop(e: React.DragEvent, newStatus: TicketStatus) {
    e.preventDefault()
    const id = e.dataTransfer.getData("ticketId")
    const ticket = tickets.find((t) => t.id === id)
    if (!ticket || ticket.status === newStatus) return
    if (!STATUS_TRANSITIONS[ticket.status]?.includes(newStatus)) return

    // Optimistic update
    setTickets((prev) => prev.map((t) => t.id === id ? { ...t, status: newStatus } : t))
    setDraggingId(null)
    setOverColumn(null)

    startTransition(async () => {
      const result = await updateTicketStatus({ id, status: newStatus })
      if (!result.success) {
        // Revert on failure
        setTickets((prev) => prev.map((t) => t.id === id ? { ...t, status: ticket.status } : t))
      }
      router.refresh()
    })
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {COLUMNS.map((col) => (
        <KanbanColumn
          key={col.status}
          {...col}
          tickets={columnTickets(col.status)}
          isOver={overColumn === col.status}
          canDrop={canDrop && overColumn === col.status}
          projectId={projectId}
          draggingId={draggingId}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        />
      ))}
    </div>
  )
}
