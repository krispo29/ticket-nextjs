// components/tickets/TicketDetail.tsx
"use client"

import { useState, useTransition, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import { formatDistanceToNow, format } from "date-fns"
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Tag,
  Trash2,
  UserPlus,
  X,
} from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useDropzone } from "@uploadthing/react"
import { generateClientDropzoneAccept } from "uploadthing/client"
import { cn } from "@/lib/utils"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { ScrollArea } from "@/components/ui/scroll-area"

import { createCommentSchema, type CreateCommentInput } from "@/lib/validations/ticket.schema"
import {
  updateTicketStatus,
  assignTicket,
  unassignTicket,
  deleteTicket,
} from "@/actions/ticket.actions"
import {
  createComment,
  updateComment,
  deleteComment,
} from "@/actions/comment.actions"
import { useUploadThing } from "@/lib/uploadthing/client"

// ─── Types ────────────────────────────────────────────────────────────────────

type TicketStatus = "open" | "in_progress" | "on_hold" | "in_review" | "resolved" | "closed"
type TicketPriority = "low" | "medium" | "high" | "urgent"
type UserRole = "admin" | "agent" | "client"

interface TicketUser {
  id: string
  name: string
  image?: string | null
  email?: string
  role?: UserRole
}

interface Comment {
  id: string
  body: string
  isInternal: boolean
  createdAt: Date
  editedAt?: Date | null
  user: TicketUser
  attachments: Attachment[]
}

interface Attachment {
  id: string
  fileName: string
  fileUrl: string
  fileSize: number
  mimeType: string
  uploadedBy: { id: string; name: string }
  createdAt: Date
}

interface HistoryEntry {
  id: string
  fieldName: string
  oldValue?: string | null
  newValue?: string | null
  changedAt: Date
  changedBy: { id: string; name: string }
}

interface SubTicket {
  id: string
  ticketNumber: string
  title: string
  status: TicketStatus
  priority: TicketPriority
}

interface ParentTicket {
  id: string
  ticketNumber: string
  title: string
  status: TicketStatus
}

interface Ticket {
  id: string
  ticketNumber: string
  title: string
  description?: string | null
  status: TicketStatus
  priority: TicketPriority
  category: string
  tags: string[]
  dueDate?: Date | null
  resolvedAt?: Date | null
  createdAt: Date
  updatedAt: Date
  project: { id: string; name: string; slug: string }
  createdBy: TicketUser
  assignments: { user: TicketUser; assignedBy: { id: string; name: string } }[]
  comments: Comment[]
  attachments: Attachment[]
  history: HistoryEntry[]
  parentTicket?: ParentTicket | null
  subTickets: SubTicket[]
}

interface TicketDetailProps {
  ticket: Ticket
  currentUser: TicketUser & { role: UserRole; orgId: string }
  availableAgents?: TicketUser[]
}

// ─── Config ───────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<TicketStatus, { label: string; className: string; dot: string }> = {
  open: { label: "Open", className: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-400" },
  in_progress: { label: "In Progress", className: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-500" },
  on_hold: { label: "On Hold", className: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  in_review: { label: "In Review", className: "bg-purple-50 text-purple-700 border-purple-200", dot: "bg-purple-500" },
  resolved: { label: "Resolved", className: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  closed: { label: "Closed", className: "bg-zinc-100 text-zinc-600 border-zinc-200", dot: "bg-zinc-400" },
}

const PRIORITY_CONFIG: Record<TicketPriority, { label: string; className: string }> = {
  low: { label: "Low", className: "bg-slate-100 text-slate-700 border-slate-200" },
  medium: { label: "Medium", className: "bg-blue-50 text-blue-700 border-blue-200" },
  high: { label: "High", className: "bg-amber-50 text-amber-700 border-amber-200" },
  urgent: { label: "Urgent", className: "bg-red-50 text-red-700 border-red-200" },
}

const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  open: ["in_progress", "on_hold", "closed"],
  in_progress: ["on_hold", "in_review", "resolved"],
  on_hold: ["in_progress", "closed"],
  in_review: ["in_progress", "resolved"],
  resolved: ["closed", "in_progress"],
  closed: ["open"],
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function UserAvatar({ user, size = "sm" }: { user: TicketUser; size?: "sm" | "md" }) {
  const sizeClass = size === "sm" ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm"
  const initials = user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
  return (
    <Avatar className={sizeClass}>
      <AvatarImage src={user.image ?? undefined} alt={user.name} />
      <AvatarFallback className="font-medium">{initials}</AvatarFallback>
    </Avatar>
  )
}

function StatusBadge({ status }: { status: TicketStatus }) {
  const cfg = STATUS_CONFIG[status]
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", cfg.className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dot)} />
      {cfg.label}
    </span>
  )
}

function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const cfg = PRIORITY_CONFIG[priority]
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium", cfg.className)}>
      {cfg.label}
    </span>
  )
}

function FileSize({ bytes }: { bytes: number }) {
  if (bytes === 0) return null
  if (bytes < 1024 * 1024) return <>{(bytes / 1024).toFixed(0)} KB</>
  return <>{(bytes / 1024 / 1024).toFixed(1)} MB</>
}

// ─── Sidebar Metadata Section ─────────────────────────────────────────────────

function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
      {children}
    </div>
  )
}

// ─── Comment Item ─────────────────────────────────────────────────────────────

function CommentItem({
  comment,
  currentUser,
  onUpdate,
  onDelete,
}: {
  comment: Comment
  currentUser: TicketUser & { role: UserRole }
  onUpdate: (id: string, body: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [editBody, setEditBody] = useState(comment.body)
  const [isPending, startTransition] = useTransition()

  const canEdit = comment.user.id === currentUser.id || currentUser.role === "admin"
  const canDelete = comment.user.id === currentUser.id || currentUser.role === "admin"

  const handleUpdate = () => {
    startTransition(async () => {
      await onUpdate(comment.id, editBody)
      setIsEditing(false)
    })
  }

  return (
    <div className={cn(
      "flex gap-3 rounded-lg p-3 transition-colors",
      comment.isInternal ? "border border-amber-200/60 bg-amber-50/40 dark:border-amber-800/40 dark:bg-amber-950/20" : "bg-muted/20"
    )}>
      <UserAvatar user={comment.user} />
      <div className="min-w-0 flex-1 space-y-1.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{comment.user.name}</span>
            {comment.user.role && comment.user.role !== "client" && (
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {comment.user.role}
              </span>
            )}
            {comment.isInternal && (
              <span className="inline-flex items-center gap-1 rounded-sm bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/50 dark:text-amber-400">
                <Lock className="h-2.5 w-2.5" />
                Internal note
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <time className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                  </time>
                </TooltipTrigger>
                <TooltipContent>
                  {format(new Date(comment.createdAt), "PPpp")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {comment.editedAt && (
              <span className="text-xs text-muted-foreground">(edited)</span>
            )}
            {(canEdit || canDelete) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-6 w-6">
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-36">
                  {canEdit && (
                    <DropdownMenuItem onClick={() => setIsEditing(true)}>
                      <Edit2 className="mr-2 h-3.5 w-3.5" />
                      Edit
                    </DropdownMenuItem>
                  )}
                  {canDelete && (
                    <>
                      {canEdit && <DropdownMenuSeparator />}
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => onDelete(comment.id)}
                      >
                        <Trash2 className="mr-2 h-3.5 w-3.5" />
                        Delete
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {/* Body */}
        {isEditing ? (
          <div className="space-y-2">
            <Textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="min-h-[80px] text-sm"
              autoFocus
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={handleUpdate} disabled={isPending}>
                {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => { setIsEditing(false); setEditBody(comment.body) }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {comment.body}
          </p>
        )}

        {/* Attachments */}
        {comment.attachments.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {comment.attachments.map((att) => (
              <a
                key={att.id}
                href={att.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <Paperclip className="h-3 w-3" />
                <span className="max-w-[160px] truncate">{att.fileName}</span>
                <ExternalLink className="h-3 w-3 opacity-50" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Comment Form ─────────────────────────────────────────────────────────────

function CommentForm({
  ticketId,
  currentUserRole,
  isClosed,
  onSuccess,
}: {
  ticketId: string
  currentUserRole: UserRole
  isClosed: boolean
  onSuccess: () => void
}) {
  const [isPending, startTransition] = useTransition()
  const [files, setFiles] = useState<File[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const form = useForm<CreateCommentInput>({
    resolver: zodResolver(createCommentSchema),
    defaultValues: { 
      ticketId, 
      body: "", 
      isInternal: false, 
      attachmentKeys: [],
    } as CreateCommentInput,
  })

  const { startUpload } = useUploadThing("ticketAttachment", {
    onUploadError: () => {
      setError("Upload failed. Please try again.")
      setIsUploading(false)
    },
  })

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (accepted) => setFiles((prev) => [...prev, ...accepted].slice(0, 10)),
    accept: generateClientDropzoneAccept(["image", "pdf", "video", "text"]),
    maxSize: 16 * 1024 * 1024,
    disabled: isClosed,
  })

  const isInternal = form.watch("isInternal")

  async function onSubmit(values: CreateCommentInput) {
    setError(null)
    let attachmentKeys: string[] = []
    if (files.length > 0) {
      setIsUploading(true)
      try {
        const uploaded = await startUpload(files)
        attachmentKeys = uploaded?.map((u) => u.key) ?? []
      } catch {
        setError("Upload failed. Please try again.")
        setIsUploading(false)
        return
      }
      setIsUploading(false)
    }

    startTransition(async () => {
      const result = await createComment({ ...values, attachmentKeys })
      if (!result.success) {
        setError(result.error)
        return
      }
      form.reset({ ticketId, body: "", isInternal: false, attachmentKeys: [] })
      setFiles([])
      onSuccess()
    })
  }

  if (isClosed) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-center text-sm text-muted-foreground">
        This ticket is closed. Reopen it to add comments.
      </div>
    )
  }

  const isSubmitting = isPending || isUploading

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
      {error && (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-sm">{error}</AlertDescription>
        </Alert>
      )}

      {/* Dropzone wrapper + textarea */}
      <div
        {...getRootProps()}
        className={cn(
          "relative rounded-lg border transition-colors",
          isDragActive ? "border-primary/60 bg-primary/5" : "border-border",
          isInternal && "border-amber-300/60 bg-amber-50/20 dark:border-amber-700/40 dark:bg-amber-950/10"
        )}
      >
        <input {...getInputProps()} />
        <Textarea
          {...form.register("body")}
          ref={textareaRef}
          placeholder={
            isInternal
              ? "Write an internal note (only visible to agents and admins)…"
              : "Write a reply…"
          }
          className="min-h-[100px] resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 text-sm leading-relaxed"
          disabled={isSubmitting}
        />
        {isDragActive && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-primary/10">
            <p className="text-sm font-medium text-primary">Drop files to attach</p>
          </div>
        )}
      </div>

      {/* Files */}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <div key={i} className="flex items-center gap-1.5 rounded border border-border bg-muted/50 px-2.5 py-1.5 text-xs">
              <Paperclip className="h-3 w-3 text-muted-foreground" />
              <span className="max-w-[120px] truncate">{f.name}</span>
              <button type="button" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))}>
                <X className="h-3 w-3 text-muted-foreground hover:text-destructive" />
              </button>
            </div>
          ))}
        </div>
      )}

      {form.formState.errors.body && (
        <p className="text-xs text-destructive">{form.formState.errors.body.message}</p>
      )}

      {/* Footer bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* Attach button */}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => document.getElementById("comment-file-input")?.click()}
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Attach files</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <input
            id="comment-file-input"
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const selected = Array.from(e.target.files ?? [])
              setFiles((prev) => [...prev, ...selected].slice(0, 10))
              e.target.value = ""
            }}
          />

          {/* Internal toggle (agents + admins only) */}
          {currentUserRole !== "client" && (
            <div className="flex items-center gap-2">
              <Switch
                id="is-internal"
                checked={isInternal}
                onCheckedChange={(v) => form.setValue("isInternal", v)}
                className="data-[state=checked]:bg-amber-500"
              />
              <Label
                htmlFor="is-internal"
                className={cn(
                  "cursor-pointer select-none text-xs",
                  isInternal ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"
                )}
              >
                <Lock className="mr-1 inline h-3 w-3" />
                Internal note
              </Label>
            </div>
          )}
        </div>

        <Button type="submit" size="sm" disabled={isSubmitting} className="min-w-[90px]">
          {isSubmitting ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
          )}
          {isUploading ? "Uploading…" : "Reply"}
        </Button>
      </div>
    </form>
  )
}

// ─── History Entry ────────────────────────────────────────────────────────────

function HistoryItem({ entry }: { entry: HistoryEntry }) {
  const label = entry.fieldName.replace(/_/g, " ")

  return (
    <div className="flex items-start gap-2 text-xs text-muted-foreground">
      <div className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-muted-foreground/40" />
      <div className="min-w-0">
        <span className="font-medium text-foreground">{entry.changedBy.name}</span>
        {" changed "}
        <span className="font-medium text-foreground">{label}</span>
        {entry.oldValue && (
          <>
            {" from "}
            <span className="rounded bg-muted px-1 py-0.5 font-mono">{entry.oldValue}</span>
          </>
        )}
        {entry.newValue && (
          <>
            {" to "}
            <span className="rounded bg-muted px-1 py-0.5 font-mono">{entry.newValue}</span>
          </>
        )}
        <span className="ml-2 opacity-60">
          {formatDistanceToNow(new Date(entry.changedAt), { addSuffix: true })}
        </span>
      </div>
    </div>
  )
}

// ─── Main TicketDetail ────────────────────────────────────────────────────────

export function TicketDetail({
  ticket: initialTicket,
  currentUser,
  availableAgents = [],
}: TicketDetailProps) {
  const router = useRouter()
  const [ticket, setTicket] = useState(initialTicket)
  const [isPending, startTransition] = useTransition()
  const [activeTab, setActiveTab] = useState<"comments" | "history" | "attachments">("comments")
  const [isDeleting, setIsDeleting] = useState(false)

  const isAgent = currentUser.role === "agent" || currentUser.role === "admin"
  const isAdmin = currentUser.role === "admin"
  const isClosed = ticket.status === "closed"
  const isOverdue = ticket.dueDate && new Date(ticket.dueDate) < new Date() && !isClosed

  const availableStatuses = STATUS_TRANSITIONS[ticket.status]

  // ─── Actions ───────────────────────────────────────────────────────────────

  async function handleStatusChange(newStatus: TicketStatus) {
    startTransition(async () => {
      const result = await updateTicketStatus({ id: ticket.id, status: newStatus })
      if (result.success) {
        setTicket((prev) => ({
          ...prev,
          status: newStatus,
          resolvedAt: newStatus === "resolved" ? new Date() : prev.resolvedAt,
        }))
        router.refresh()
      }
    })
  }

  async function handleAssign(userId: string) {
    startTransition(async () => {
      await assignTicket({ ticketId: ticket.id, userId })
      router.refresh()
    })
  }

  async function handleUnassign(userId: string) {
    startTransition(async () => {
      await unassignTicket(ticket.id, userId)
      router.refresh()
    })
  }

  async function handleDelete() {
    if (!confirm("Are you sure you want to delete this ticket? This cannot be undone.")) return
    setIsDeleting(true)
    const result = await deleteTicket(ticket.id)
    if (result.success) {
      router.push("/tickets")
      router.refresh()
    } else {
      setIsDeleting(false)
    }
  }

  async function handleUpdateComment(id: string, body: string) {
    await updateComment({ id, body })
    router.refresh()
  }

  async function handleDeleteComment(id: string) {
    if (!confirm("Delete this comment?")) return
    await deleteComment(id)
    router.refresh()
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <TooltipProvider>
      <div className="flex min-h-screen flex-col">
        {/* Top bar */}
        <div className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground"
              onClick={() => router.back()}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <div className="flex items-center gap-2">
              {isAgent && availableStatuses.length > 0 && (
                <Select
                  value={ticket.status}
                  onValueChange={(v) => handleStatusChange(v as TicketStatus)}
                  disabled={isPending}
                >
                  <SelectTrigger className="h-8 w-[150px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[ticket.status, ...availableStatuses].map((s) => (
                      <SelectItem key={s} value={s}>
                        <StatusBadge status={s as TicketStatus} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {isAdmin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={handleDelete}
                      disabled={isDeleting}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete ticket
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-[1fr_280px]">

            {/* Main column */}
            <div className="min-w-0 space-y-6">

              {/* Header */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-mono font-medium text-foreground">{ticket.ticketNumber}</span>
                  <span>·</span>
                  <a
                    href={`/projects/${ticket.project.id}`}
                    className="hover:text-foreground hover:underline"
                  >
                    {ticket.project.name}
                  </a>
                  <span>·</span>
                  <span>
                    Opened{" "}
                    {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                  </span>
                  <span>by</span>
                  <span className="font-medium text-foreground">{ticket.createdBy.name}</span>
                </div>

                <h1 className="text-2xl font-semibold leading-snug tracking-tight text-foreground">
                  {ticket.title}
                </h1>

                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={ticket.status} />
                  <PriorityBadge priority={ticket.priority} />
                  <Badge variant="outline" className="text-xs font-normal capitalize">
                    {ticket.category}
                  </Badge>
                  {isOverdue && (
                    <Badge variant="destructive" className="gap-1 text-xs">
                      <Clock className="h-3 w-3" />
                      Overdue
                    </Badge>
                  )}
                  {ticket.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-xs font-normal">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Parent ticket */}
              {ticket.parentTicket && (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
                  <Link2 className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">Part of</span>
                  <a
                    href={`/tickets/${ticket.parentTicket.id}`}
                    className="font-medium text-foreground hover:underline"
                  >
                    {ticket.parentTicket.ticketNumber}: {ticket.parentTicket.title}
                  </a>
                  <StatusBadge status={ticket.parentTicket.status} />
                </div>
              )}

              {/* Description */}
              {ticket.description && (
                <div className="rounded-lg border border-border bg-muted/20 px-4 py-4">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {ticket.description}
                  </p>
                </div>
              )}

              {/* Sub-tickets */}
              {ticket.subTickets.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Sub-tickets ({ticket.subTickets.length})
                  </h3>
                  <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                    {ticket.subTickets.map((sub) => (
                      <a
                        key={sub.id}
                        href={`/tickets/${sub.id}`}
                        className="flex items-center gap-3 bg-background px-4 py-2.5 text-sm transition-colors hover:bg-muted/30"
                      >
                        <StatusBadge status={sub.status} />
                        <span className="font-mono text-xs text-muted-foreground">{sub.ticketNumber}</span>
                        <span className="flex-1 truncate font-medium text-foreground">{sub.title}</span>
                        <PriorityBadge priority={sub.priority} />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Tabs */}
              <div>
                <div className="flex gap-1 border-b border-border">
                  {[
                    { key: "comments", label: "Comments", count: ticket.comments.length, icon: MessageSquare },
                    { key: "history", label: "History", count: ticket.history.length, icon: History },
                    { key: "attachments", label: "Attachments", count: ticket.attachments.length, icon: Paperclip },
                  ].map(({ key, label, count, icon: Icon }) => (
                    <button
                      key={key}
                      onClick={() => setActiveTab(key as typeof activeTab)}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-2 text-sm font-medium transition-colors",
                        activeTab === key
                          ? "border-b-2 border-foreground text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                      {count > 0 && (
                        <span className={cn(
                          "rounded-full px-1.5 py-0.5 text-xs",
                          activeTab === key ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                        )}>
                          {count}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="pt-4">
                  {/* Comments tab */}
                  {activeTab === "comments" && (
                    <div className="space-y-4">
                      {ticket.comments.length === 0 ? (
                        <div className="py-8 text-center text-sm text-muted-foreground">
                          No comments yet. Be the first to reply.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {ticket.comments.map((comment) => (
                            <CommentItem
                              key={comment.id}
                              comment={comment}
                              currentUser={currentUser}
                              onUpdate={handleUpdateComment}
                              onDelete={handleDeleteComment}
                            />
                          ))}
                        </div>
                      )}
                      <Separator />
                      <CommentForm
                        ticketId={ticket.id}
                        currentUserRole={currentUser.role}
                        isClosed={isClosed}
                        onSuccess={() => router.refresh()}
                      />
                    </div>
                  )}

                  {/* History tab */}
                  {activeTab === "history" && (
                    <div className="space-y-3">
                      {ticket.history.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted-foreground">No changes recorded yet.</p>
                      ) : (
                        ticket.history.map((entry) => (
                          <HistoryItem key={entry.id} entry={entry} />
                        ))
                      )}
                    </div>
                  )}

                  {/* Attachments tab */}
                  {activeTab === "attachments" && (
                    <div className="space-y-2">
                      {ticket.attachments.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted-foreground">No attachments yet.</p>
                      ) : (
                        ticket.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={att.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-3 rounded-lg border border-border bg-background px-4 py-3 text-sm transition-colors hover:bg-muted/30"
                          >
                            <Paperclip className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-foreground">{att.fileName}</p>
                              <p className="text-xs text-muted-foreground">
                                Uploaded by {att.uploadedBy.name} · <FileSize bytes={att.fileSize} />
                              </p>
                            </div>
                            <ExternalLink className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                          </a>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <aside className="space-y-5">

              {/* Assignees */}
              <SidebarSection title="Assignees">
                <div className="space-y-2">
                  {ticket.assignments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Unassigned</p>
                  ) : (
                    ticket.assignments.map(({ user }) => (
                      <div key={user.id} className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <UserAvatar user={user} />
                          <span className="truncate text-sm font-medium">{user.name}</span>
                        </div>
                        {isAgent && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={() => handleUnassign(user.id)}
                            disabled={isPending}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    ))
                  )}

                  {isAgent && availableAgents.length > 0 && (
                    <Select onValueChange={handleAssign} disabled={isPending}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Assign agent…" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableAgents
                          .filter((a) => !ticket.assignments.find((as) => as.user.id === a.id))
                          .map((agent) => (
                            <SelectItem key={agent.id} value={agent.id}>
                              <div className="flex items-center gap-2">
                                <UserAvatar user={agent} />
                                {agent.name}
                              </div>
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </SidebarSection>

              <Separator />

              {/* Details */}
              <SidebarSection title="Details">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <StatusBadge status={ticket.status} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Priority</span>
                    <PriorityBadge priority={ticket.priority} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Category</span>
                    <span className="capitalize font-medium">{ticket.category}</span>
                  </div>
                  {ticket.dueDate && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Due date</span>
                      <span className={cn("font-medium tabular-nums", isOverdue && "text-destructive")}>
                        {format(new Date(ticket.dueDate), "MMM d, yyyy")}
                      </span>
                    </div>
                  )}
                  {ticket.resolvedAt && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Resolved</span>
                      <span className="font-medium tabular-nums text-emerald-600">
                        {format(new Date(ticket.resolvedAt), "MMM d")}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Created</span>
                    <Tooltip>
                      <TooltipTrigger>
                        <span className="tabular-nums">
                          {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        {format(new Date(ticket.createdAt), "PPpp")}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Updated</span>
                    <Tooltip>
                      <TooltipTrigger>
                        <span className="tabular-nums">
                          {formatDistanceToNow(new Date(ticket.updatedAt), { addSuffix: true })}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        {format(new Date(ticket.updatedAt), "PPpp")}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              </SidebarSection>

              {/* Tags */}
              {ticket.tags.length > 0 && (
                <>
                  <Separator />
                  <SidebarSection title="Tags">
                    <div className="flex flex-wrap gap-1.5">
                      {ticket.tags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="text-xs font-normal">
                          <Tag className="mr-1 h-2.5 w-2.5" />
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </SidebarSection>
                </>
              )}

              {/* Reporter */}
              <Separator />
              <SidebarSection title="Reporter">
                <div className="flex items-center gap-2">
                  <UserAvatar user={ticket.createdBy} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{ticket.createdBy.name}</p>
                    {ticket.createdBy.email && (
                      <p className="truncate text-xs text-muted-foreground">{ticket.createdBy.email}</p>
                    )}
                  </div>
                </div>
              </SidebarSection>
            </aside>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}
