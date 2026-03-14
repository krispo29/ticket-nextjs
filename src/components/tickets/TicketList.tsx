// components/tickets/TicketList.tsx
"use client"

import { useState, useTransition, useCallback, useEffect, useRef } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { formatDistanceToNow, format, isPast, isToday, isTomorrow } from "date-fns"
import {
  AlertCircle,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Skeleton } from "@/components/ui/skeleton"

import { StatusBadge, PriorityBadge, CategoryBadge } from "@/components/tickets/StatusBadge"
import type { TicketStatus, TicketPriority, TicketCategory } from "@/components/tickets/StatusBadge"
import { listTickets } from "@/actions/ticket.actions"

// ─── Types ────────────────────────────────────────────────────────────────────

interface TicketUser {
  id: string
  name: string
  image?: string | null
}

interface TicketRow {
  id: string
  ticketNumber: string
  title: string
  status: TicketStatus
  priority: TicketPriority
  category: TicketCategory
  tags: string[]
  dueDate?: Date | string | null
  createdAt: Date | string
  updatedAt: Date | string
  createdBy: TicketUser
  project: { id: string; name: string; slug: string }
  assignments: { user: TicketUser }[]
  _count?: { comments?: number; attachments?: number }
}

type OrderBy = "createdAt" | "updatedAt" | "priority" | "dueDate"
type OrderDir = "asc" | "desc"

interface TicketListProps {
  initialTickets: TicketRow[]
  initialTotal: number
  initialPage: number
  pageSize?: number
  projectId?: string
  /** hide project column when inside a single project view */
  hideProject?: boolean
  userRole: "admin" | "agent" | "client"
  currentUserId: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function UserAvatar({ user }: { user: TicketUser }) {
  const initials = user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
  return (
    <Avatar className="h-6 w-6 text-[10px]">
      <AvatarImage src={user.image ?? undefined} alt={user.name} />
      <AvatarFallback className="font-medium">{initials}</AvatarFallback>
    </Avatar>
  )
}

function DueDateChip({ date }: { date: Date | string }) {
  const d = new Date(date)
  const overdue = isPast(d) && !isToday(d)
  const dueSoon = isToday(d) || isTomorrow(d)

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
        overdue && "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400",
        dueSoon && !overdue && "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400",
        !overdue && !dueSoon && "bg-slate-100 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400"
      )}
    >
      <Clock className="h-2.5 w-2.5" />
      {overdue ? "Overdue" : isToday(d) ? "Today" : isTomorrow(d) ? "Tomorrow" : format(d, "MMM d")}
    </span>
  )
}

// ─── Filter Pill ──────────────────────────────────────────────────────────────

function FilterPill({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground">
      {label}
      <button type="button" onClick={onRemove} className="ml-0.5 rounded-full hover:text-destructive">
        <X className="h-3 w-3" />
      </button>
    </span>
  )
}

// ─── Skeleton Row ─────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <div className="flex items-center gap-4 border-b border-border px-4 py-3.5 last:border-0">
      <Skeleton className="h-4 w-4 rounded" />
      <Skeleton className="h-4 w-20 rounded-full" />
      <Skeleton className="h-4 w-4 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-4 w-3/5 rounded" />
        <Skeleton className="h-3 w-1/3 rounded" />
      </div>
      <Skeleton className="h-5 w-16 rounded-full" />
      <Skeleton className="h-5 w-16 rounded-full" />
      <div className="flex gap-1">
        <Skeleton className="h-6 w-6 rounded-full" />
      </div>
    </div>
  )
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({ hasFilters, userRole }: { hasFilters: boolean; userRole: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-muted/40">
        <AlertCircle className="h-7 w-7 text-muted-foreground/50" />
      </div>
      <h3 className="mb-1 text-sm font-medium text-foreground">
        {hasFilters ? "No tickets match your filters" : "No tickets yet"}
      </h3>
      <p className="mb-5 max-w-xs text-sm text-muted-foreground">
        {hasFilters
          ? "Try adjusting or clearing your filters to see more results."
          : userRole === "client"
          ? "Submit your first ticket and we'll get right on it."
          : "Tickets submitted by clients will appear here."}
      </p>
      {userRole === "client" && !hasFilters && (
        <Button size="sm" asChild>
          <a href="/tickets/new">
            <Plus className="mr-1.5 h-4 w-4" />
            New ticket
          </a>
        </Button>
      )}
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function TicketList({
  initialTickets,
  initialTotal,
  initialPage,
  pageSize = 20,
  projectId,
  hideProject = false,
  userRole,
  currentUserId,
}: TicketListProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  // ─── Filter state ──────────────────────────────────────────────────────────

  const [tickets, setTickets] = useState(initialTickets)
  const [total, setTotal] = useState(initialTotal)
  const [page, setPage] = useState(initialPage)

  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const [statusFilter, setStatusFilter] = useState<TicketStatus[]>(
    (searchParams.get("status")?.split(",").filter(Boolean) as TicketStatus[]) ?? []
  )
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority[]>(
    (searchParams.get("priority")?.split(",").filter(Boolean) as TicketPriority[]) ?? []
  )
  const [categoryFilter, setCategoryFilter] = useState<TicketCategory[]>(
    (searchParams.get("category")?.split(",").filter(Boolean) as TicketCategory[]) ?? []
  )
  const [assignedToMe, setAssignedToMe] = useState(searchParams.get("assignedToMe") === "true")
  const [orderBy, setOrderBy] = useState<OrderBy>((searchParams.get("orderBy") as OrderBy) ?? "createdAt")
  const [orderDir, setOrderDir] = useState<OrderDir>((searchParams.get("orderDir") as OrderDir) ?? "desc")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(false)

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout>>(null)

  // ─── Fetch ─────────────────────────────────────────────────────────────────

  const fetchTickets = useCallback(
    async (params: {
      search?: string
      status?: TicketStatus[]
      priority?: TicketPriority[]
      category?: TicketCategory[]
      assignedToMe?: boolean
      orderBy?: OrderBy
      orderDir?: OrderDir
      page?: number
    }) => {
      setIsLoading(true)
      try {
        const result = await listTickets({
          projectId,
          search: params.search,
          status: params.status?.[0],
          priority: params.priority?.[0],
          category: params.category?.[0],
          assignedToMe: params.assignedToMe,
          orderBy: params.orderBy ?? orderBy,
          orderDir: params.orderDir ?? orderDir,
          page: params.page ?? 1,
          pageSize,
        })
        if (result.success) {
          setTickets(result.data.tickets as unknown as TicketRow[])
          setTotal(result.data.total)
          setPage(result.data.page)
          setSelected(new Set())
        }
      } finally {
        setIsLoading(false)
      }
    },
    [projectId, pageSize, orderBy, orderDir]
  )

  // Debounced search
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    searchDebounceRef.current = setTimeout(() => {
      fetchTickets({ search, status: statusFilter, priority: priorityFilter, category: categoryFilter, assignedToMe, page: 1 })
    }, 350)
    return () => { if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current) }
  }, [search])

  // ─── Filter helpers ────────────────────────────────────────────────────────

  function applyFilters(overrides: Partial<{
    status: TicketStatus[]
    priority: TicketPriority[]
    category: TicketCategory[]
    assignedToMe: boolean
    orderBy: OrderBy
    orderDir: OrderDir
    page: number
  }> = {}) {
    const s = overrides.status ?? statusFilter
    const p = overrides.priority ?? priorityFilter
    const c = overrides.category ?? categoryFilter
    const a = overrides.assignedToMe ?? assignedToMe
    const ob = overrides.orderBy ?? orderBy
    const od = overrides.orderDir ?? orderDir
    const pg = overrides.page ?? 1
    fetchTickets({ search, status: s, priority: p, category: c, assignedToMe: a, orderBy: ob, orderDir: od, page: pg })
  }

  function toggleStatus(s: TicketStatus) {
    const next = statusFilter.includes(s)
      ? statusFilter.filter((x) => x !== s)
      : [...statusFilter, s]
    setStatusFilter(next)
    applyFilters({ status: next })
  }

  function togglePriority(p: TicketPriority) {
    const next = priorityFilter.includes(p)
      ? priorityFilter.filter((x) => x !== p)
      : [...priorityFilter, p]
    setPriorityFilter(next)
    applyFilters({ priority: next })
  }

  function toggleCategory(c: TicketCategory) {
    const next = categoryFilter.includes(c)
      ? categoryFilter.filter((x) => x !== c)
      : [...categoryFilter, c]
    setCategoryFilter(next)
    applyFilters({ category: next })
  }

  function clearAllFilters() {
    setSearch("")
    setStatusFilter([])
    setPriorityFilter([])
    setCategoryFilter([])
    setAssignedToMe(false)
    fetchTickets({ page: 1 })
  }

  function handleSort(field: OrderBy) {
    const nextDir: OrderDir = orderBy === field && orderDir === "desc" ? "asc" : "desc"
    setOrderBy(field)
    setOrderDir(nextDir)
    applyFilters({ orderBy: field, orderDir: nextDir })
  }

  function handlePage(p: number) {
    applyFilters({ page: p })
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  // ─── Selection helpers ─────────────────────────────────────────────────────

  const allSelected = tickets.length > 0 && tickets.every((t) => selected.has(t.id))
  const someSelected = tickets.some((t) => selected.has(t.id))

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set())
    } else {
      setSelected(new Set(tickets.map((t) => t.id)))
    }
  }

  function toggleRow(id: string) {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  // ─── Computed ──────────────────────────────────────────────────────────────

  const hasFilters =
    search.length > 0 ||
    statusFilter.length > 0 ||
    priorityFilter.length > 0 ||
    categoryFilter.length > 0 ||
    assignedToMe

  const pageCount = Math.ceil(total / pageSize)

  const STATUS_OPTIONS: TicketStatus[] = ["open", "in_progress", "on_hold", "in_review", "resolved", "closed"]
  const PRIORITY_OPTIONS: TicketPriority[] = ["urgent", "high", "medium", "low"]
  const CATEGORY_OPTIONS: TicketCategory[] = ["bug", "feature", "question", "billing", "other"]

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <TooltipProvider>
      <div className="space-y-3">

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tickets…"
              className="h-9 pl-8 pr-8 text-sm"
            />
            {search && (
              <button
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                onClick={() => { setSearch(""); applyFilters({ page: 1 }) }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Status filter */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5 text-sm">
                <Filter className="h-3.5 w-3.5" />
                Status
                {statusFilter.length > 0 && (
                  <span className="ml-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
                    {statusFilter.length}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Filter by status</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {STATUS_OPTIONS.map((s) => (
                <DropdownMenuCheckboxItem
                  key={s}
                  checked={statusFilter.includes(s)}
                  onCheckedChange={() => toggleStatus(s)}
                >
                  <StatusBadge status={s} size="xs" />
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Priority filter */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5 text-sm">
                Priority
                {priorityFilter.length > 0 && (
                  <span className="ml-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
                    {priorityFilter.length}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-40">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Filter by priority</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {PRIORITY_OPTIONS.map((p) => (
                <DropdownMenuCheckboxItem
                  key={p}
                  checked={priorityFilter.includes(p)}
                  onCheckedChange={() => togglePriority(p)}
                >
                  <PriorityBadge priority={p} size="xs" />
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Category filter */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5 text-sm">
                Category
                {categoryFilter.length > 0 && (
                  <span className="ml-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
                    {categoryFilter.length}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Filter by category</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {CATEGORY_OPTIONS.map((c) => (
                <DropdownMenuCheckboxItem
                  key={c}
                  checked={categoryFilter.includes(c)}
                  onCheckedChange={() => toggleCategory(c)}
                >
                  <CategoryBadge category={c} size="xs" />
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Sort */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5 text-sm">
                <ArrowUpDown className="h-3.5 w-3.5" />
                Sort
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Sort by</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup value={`${orderBy}-${orderDir}`}>
                {(["createdAt", "updatedAt", "priority", "dueDate"] as OrderBy[]).map((field) => (
                  <DropdownMenuRadioItem
                    key={field}
                    value={`${field}-desc`}
                    onClick={() => handleSort(field)}
                  >
                    <span className="capitalize">{field.replace(/([A-Z])/g, " $1").toLowerCase()}</span>
                    {orderBy === field && (
                      <span className="ml-auto text-xs text-muted-foreground">
                        {orderDir === "desc" ? "↓" : "↑"}
                      </span>
                    )}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Assigned to me (agents/admins) */}
          {userRole !== "client" && (
            <Button
              variant={assignedToMe ? "secondary" : "outline"}
              size="sm"
              className="h-9 text-sm"
              onClick={() => {
                const next = !assignedToMe
                setAssignedToMe(next)
                applyFilters({ assignedToMe: next })
              }}
            >
              My tickets
            </Button>
          )}

          {/* New ticket CTA */}
          <Button size="sm" className="ml-auto h-9" asChild>
            <a href={`/tickets/new${projectId ? `?projectId=${projectId}` : ""}`}>
              <Plus className="mr-1.5 h-4 w-4" />
              New ticket
            </a>
          </Button>
        </div>

        {/* Active filter pills */}
        {hasFilters && (
          <div className="flex flex-wrap items-center gap-1.5">
            {search && (
              <FilterPill label={`"${search}"`} onRemove={() => { setSearch(""); applyFilters({ page: 1 }) }} />
            )}
            {statusFilter.map((s) => (
              <FilterPill key={s} label={s.replace("_", " ")} onRemove={() => toggleStatus(s)} />
            ))}
            {priorityFilter.map((p) => (
              <FilterPill key={p} label={p} onRemove={() => togglePriority(p)} />
            ))}
            {categoryFilter.map((c) => (
              <FilterPill key={c} label={c} onRemove={() => toggleCategory(c)} />
            ))}
            {assignedToMe && (
              <FilterPill label="Assigned to me" onRemove={() => { setAssignedToMe(false); applyFilters({ assignedToMe: false }) }} />
            )}
            <button
              className="ml-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              onClick={clearAllFilters}
            >
              Clear all
            </button>
          </div>
        )}

        {/* Bulk action bar */}
        {selected.size > 0 && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-4 py-2">
            <span className="text-sm font-medium">{selected.size} selected</span>
            <div className="flex gap-2">
              {userRole !== "client" && (
                <Select onValueChange={(status) => {
                  // Bulk status update — implement as needed
                  console.log("bulk update status:", status, [...selected])
                }}>
                  <SelectTrigger className="h-7 w-auto gap-1 text-xs">
                    <SelectValue placeholder="Set status…" />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((s) => (
                      <SelectItem key={s} value={s}>
                        <StatusBadge status={s} size="xs" />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <button
              className="ml-auto text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setSelected(new Set())}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Table */}
        <div className="overflow-hidden rounded-lg border border-border bg-background">
          {/* Table header */}
          <div
            className="grid items-center border-b border-border bg-muted/30 px-4 py-2 text-xs font-medium text-muted-foreground"
            style={{
              gridTemplateColumns: hideProject
                ? "auto 1fr 110px 90px 80px 80px"
                : "auto 1fr 120px 110px 90px 80px 80px",
            }}
          >
            <div className="flex items-center pr-3">
              <Checkbox
                checked={allSelected}
                onCheckedChange={toggleAll}
                aria-label="Select all"
                className="data-[state=indeterminate]:bg-primary"
              />
            </div>
            <div>Title</div>
            {!hideProject && <div>Project</div>}
            <div>Status</div>
            <div>Priority</div>
            <div
              className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              onClick={() => handleSort("updatedAt")}
            >
              Updated
              <ArrowUpDown className="h-3 w-3" />
            </div>
            <div>Assignee</div>
          </div>

          {/* Rows */}
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
          ) : tickets.length === 0 ? (
            <EmptyState hasFilters={hasFilters} userRole={userRole} />
          ) : (
            <div className="divide-y divide-border">
              {tickets.map((ticket) => {
                const isSelected = selected.has(ticket.id)
                const isClosed = ticket.status === "closed"

                return (
                  <div
                    key={ticket.id}
                    className={cn(
                      "group grid items-center px-4 py-3 transition-colors hover:bg-muted/30",
                      isSelected && "bg-primary/5 hover:bg-primary/10",
                      isClosed && "opacity-60"
                    )}
                    style={{
                      gridTemplateColumns: hideProject
                        ? "auto 1fr 110px 90px 80px 80px"
                        : "auto 1fr 120px 110px 90px 80px 80px",
                    }}
                  >
                    {/* Checkbox */}
                    <div className="flex items-center pr-3">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleRow(ticket.id)}
                        aria-label={`Select ticket ${ticket.ticketNumber}`}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>

                    {/* Title */}
                    <div className="min-w-0 pr-4">
                      <a
                        href={`/tickets/${ticket.id}`}
                        className="group/link block"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {ticket.ticketNumber}
                          </span>
                          {ticket.dueDate && (
                            <DueDateChip date={ticket.dueDate} />
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-sm font-medium text-foreground group-hover/link:text-primary">
                          {ticket.title}
                        </p>
                        {/* Tags */}
                        {ticket.tags.length > 0 && (
                          <div className="mt-1 flex gap-1">
                            {ticket.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                              >
                                {tag}
                              </span>
                            ))}
                            {ticket.tags.length > 3 && (
                              <span className="text-[10px] text-muted-foreground">
                                +{ticket.tags.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </a>
                    </div>

                    {/* Project */}
                    {!hideProject && (
                      <div className="pr-3">
                        <span className="truncate text-xs text-muted-foreground">
                          {ticket.project.name}
                        </span>
                      </div>
                    )}

                    {/* Status */}
                    <div>
                      <StatusBadge status={ticket.status} size="xs" />
                    </div>

                    {/* Priority */}
                    <div>
                      <PriorityBadge priority={ticket.priority} size="xs" />
                    </div>

                    {/* Updated */}
                    <div>
                      <Tooltip>
                        <TooltipTrigger>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatDistanceToNow(new Date(ticket.updatedAt), { addSuffix: true })}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          {format(new Date(ticket.updatedAt), "PPpp")}
                        </TooltipContent>
                      </Tooltip>
                    </div>

                    {/* Assignees */}
                    <div>
                      {ticket.assignments.length === 0 ? (
                        <span className="text-xs text-muted-foreground/50">—</span>
                      ) : (
                        <div className="flex -space-x-2">
                          {ticket.assignments.slice(0, 3).map(({ user }) => (
                            <Tooltip key={user.id}>
                              <TooltipTrigger>
                                <UserAvatar user={user} />
                              </TooltipTrigger>
                              <TooltipContent side="top">{user.name}</TooltipContent>
                            </Tooltip>
                          ))}
                          {ticket.assignments.length > 3 && (
                            <div className="flex h-6 w-6 items-center justify-center rounded-full border border-background bg-muted text-[10px] font-medium text-muted-foreground">
                              +{ticket.assignments.length - 3}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Pagination */}
          {!isLoading && pageCount > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of{" "}
                <span className="font-medium text-foreground">{total}</span> tickets
              </p>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  disabled={page <= 1 || isLoading}
                  onClick={() => handlePage(page - 1)}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                {Array.from({ length: Math.min(pageCount, 7) }, (_, i) => {
                  const p = i + 1
                  if (pageCount > 7 && p > 3 && p < pageCount - 2 && Math.abs(p - page) > 1) {
                    return p === 4 ? (
                      <span key={p} className="px-1 text-xs text-muted-foreground">…</span>
                    ) : null
                  }
                  return (
                    <Button
                      key={p}
                      variant={p === page ? "default" : "ghost"}
                      size="icon"
                      className="h-7 w-7 text-xs"
                      onClick={() => handlePage(p)}
                    >
                      {p}
                    </Button>
                  )
                })}
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  disabled={page >= pageCount || isLoading}
                  onClick={() => handlePage(page + 1)}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}
