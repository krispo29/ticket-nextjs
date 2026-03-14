// components/tickets/TicketForm.tsx
"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { useTransition, useState } from "react"
import { format } from "date-fns"
import { CalendarIcon, Paperclip, X, Loader2, AlertCircle, Link2 } from "lucide-react"
import { useDropzone } from "@uploadthing/react"
import { generateClientDropzoneAccept } from "uploadthing/client"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Separator } from "@/components/ui/separator"

import { createTicketSchema, type CreateTicketInput } from "@/lib/validations/ticket.schema"
import { createTicket } from "@/actions/ticket.actions"
import { useUploadThing } from "@/lib/uploadthing/client"

// ─── Types ────────────────────────────────────────────────────────────────────

interface Project {
  id: string
  name: string
  slug: string
}

interface TicketFormProps {
  projects: Project[]
  defaultProjectId?: string
  parentTicketId?: string
  parentTicketNumber?: string
  onSuccess?: (ticketId: string, ticketNumber: string) => void
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low", color: "bg-slate-100 text-slate-700 border-slate-200" },
  { value: "medium", label: "Medium", color: "bg-blue-50 text-blue-700 border-blue-200" },
  { value: "high", label: "High", color: "bg-amber-50 text-amber-700 border-amber-200" },
  { value: "urgent", label: "Urgent", color: "bg-red-50 text-red-700 border-red-200" },
] as const

const CATEGORY_OPTIONS = [
  { value: "bug", label: "🐛 Bug", description: "Something isn't working" },
  { value: "feature", label: "✨ Feature", description: "New capability or enhancement" },
  { value: "question", label: "❓ Question", description: "Need clarification or help" },
  { value: "billing", label: "💳 Billing", description: "Billing or account issue" },
  { value: "other", label: "📋 Other", description: "Anything else" },
] as const

const MAX_FILE_SIZE_MB = 16
const ALLOWED_FILE_TYPES = ["image", "video", "pdf", "text"] as const

// ─── File Preview Component ───────────────────────────────────────────────────

function FilePreview({
  file,
  onRemove,
}: {
  file: File
  onRemove: () => void
}) {
  const isImage = file.type.startsWith("image/")
  const sizeKB = (file.size / 1024).toFixed(0)
  const sizeMB = (file.size / 1024 / 1024).toFixed(1)
  const displaySize = file.size > 1024 * 1024 ? `${sizeMB} MB` : `${sizeKB} KB`

  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
      {isImage ? (
        <div className="h-8 w-8 flex-shrink-0 overflow-hidden rounded">
          <img
            src={URL.createObjectURL(file)}
            alt={file.name}
            className="h-full w-full object-cover"
          />
        </div>
      ) : (
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded bg-muted">
          <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground">{file.name}</p>
        <p className="text-xs text-muted-foreground">{displaySize}</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="flex-shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

// ─── Tag Input ────────────────────────────────────────────────────────────────

function TagInput({
  value,
  onChange,
}: {
  value: string[]
  onChange: (tags: string[]) => void
}) {
  const [input, setInput] = useState("")

  const addTag = (tag: string) => {
    const trimmed = tag.trim().toLowerCase().replace(/\s+/g, "-")
    if (trimmed && !value.includes(trimmed) && value.length < 10) {
      onChange([...value, trimmed])
    }
    setInput("")
  }

  const removeTag = (tag: string) => onChange(value.filter((t) => t !== tag))

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {value.map((tag) => (
          <Badge
            key={tag}
            variant="secondary"
            className="gap-1 pr-1 text-xs font-normal"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              className="rounded hover:text-destructive"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <Input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Add tag, press Enter or comma…"
        className="h-8 text-sm"
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault()
            addTag(input)
          }
          if (e.key === "Backspace" && !input && value.length > 0) {
            removeTag(value[value.length - 1])
          }
        }}
        onBlur={() => input && addTag(input)}
        disabled={value.length >= 10}
      />
    </div>
  )
}

// ─── Main Form ────────────────────────────────────────────────────────────────

export function TicketForm({
  projects,
  defaultProjectId,
  parentTicketId,
  parentTicketNumber,
  onSuccess,
}: TicketFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [isUploading, setIsUploading] = useState(false)

  const form = useForm<CreateTicketInput>({
    resolver: zodResolver(createTicketSchema) as any,
    defaultValues: {
      title: "",
      description: "",
      projectId: defaultProjectId ?? "",
      priority: "medium",
      category: "other",
      tags: [],
      attachmentKeys: [],
      parentTicketId,
      dueDate: undefined,
    },
  })

  // ─── UploadThing ───────────────────────────────────────────────────────────

  const { startUpload } = useUploadThing("ticketAttachment", {
    onClientUploadComplete: (res) => {
      const keys = res.map((r) => r.key)
      form.setValue("attachmentKeys", keys)
      setIsUploading(false)
    },
    onUploadError: () => {
      setError("File upload failed. Please try again.")
      setIsUploading(false)
    },
  })

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (accepted) => {
      const merged = [...files, ...accepted].slice(0, 10)
      setFiles(merged)
    },
    accept: generateClientDropzoneAccept([...ALLOWED_FILE_TYPES]),
    maxSize: MAX_FILE_SIZE_MB * 1024 * 1024,
    maxFiles: 10,
    disabled: files.length >= 10,
  })

  // ─── Submit ────────────────────────────────────────────────────────────────

  async function onSubmit(values: CreateTicketInput) {
    setError(null)

    // Upload files first if any
    let attachmentKeys: string[] = []
    if (files.length > 0) {
      setIsUploading(true)
      try {
        const uploaded = await startUpload(files)
        attachmentKeys = uploaded?.map((u) => u.key) ?? []
      } catch {
        setError("File upload failed. Please try again.")
        setIsUploading(false)
        return
      }
      setIsUploading(false)
    }

    startTransition(async () => {
      const result = await createTicket({ ...values, attachmentKeys })
      if (!result.success) {
        setError(result.error)
        return
      }
      if (onSuccess) {
        onSuccess(result.data.ticketId, result.data.ticketNumber)
      } else {
        router.push(`/tickets/${result.data.ticketId}`)
        router.refresh()
      }
    })
  }

  const isSubmitting = isPending || isUploading

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

        {/* Parent ticket indicator */}
        {parentTicketNumber && (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            <Link2 className="h-3.5 w-3.5 flex-shrink-0" />
            <span>
              Creating sub-ticket under{" "}
              <span className="font-medium text-foreground">{parentTicketNumber}</span>
            </span>
          </div>
        )}

        {/* Error */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Title */}
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Title <span className="text-destructive">*</span>
              </FormLabel>
              <FormControl>
                <Input
                  placeholder="Describe the issue briefly…"
                  className="text-base"
                  value={field.value as string}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                  ref={field.ref}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Description */}
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Provide steps to reproduce, expected vs actual behavior, screenshots context…"
                  className="min-h-[140px] resize-y text-sm leading-relaxed"
                  value={field.value as string | undefined}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                  ref={field.ref}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator />

        {/* Project + Priority + Category (3 col grid) */}
        <div className="grid gap-4 sm:grid-cols-3">
          {/* Project */}
          <FormField
            control={form.control}
            name="projectId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Project <span className="text-destructive">*</span>
                </FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value as string}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select project…" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Priority */}
          <FormField
            control={form.control}
            name="priority"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Priority</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value as string}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        <span className={cn("rounded-sm px-1.5 py-0.5 text-xs font-medium border", p.color)}>
                          {p.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Category */}
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value as string}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        <div>
                          <div className="font-medium">{c.label}</div>
                          <div className="text-xs text-muted-foreground">{c.description}</div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Due Date + Tags (2 col) */}
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Due Date */}
          <FormField
            control={form.control}
            name="dueDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Due date</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {field.value ? format(field.value as Date, "PPP") : "No due date"}
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={field.value as Date}
                      onSelect={field.onChange}
                      disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                      initialFocus
                    />
                    {field.value && (
                      <div className="border-t p-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full text-muted-foreground"
                          onClick={() => field.onChange(undefined)}
                        >
                          Clear date
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Tags */}
          <FormField
            control={form.control}
            name="tags"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Tags{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({(field.value as string[])?.length || 0}/10)
                  </span>
                </FormLabel>
                <FormControl>
                  <TagInput value={field.value as string[]} onChange={field.onChange} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <Separator />

        {/* File Attachments */}
        <div className="space-y-3">
          <Label>
            Attachments{" "}
            <span className="text-xs font-normal text-muted-foreground">
              (max 10 files, {MAX_FILE_SIZE_MB}MB each)
            </span>
          </Label>

          {/* Dropzone */}
          {files.length < 10 && (
            <div
              {...getRootProps()}
              className={cn(
                "relative cursor-pointer rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors",
                isDragActive
                  ? "border-primary/60 bg-primary/5"
                  : "border-border hover:border-primary/40 hover:bg-muted/30"
              )}
            >
              <input {...getInputProps()} />
              <Paperclip
                className={cn(
                  "mx-auto mb-2 h-6 w-6",
                  isDragActive ? "text-primary" : "text-muted-foreground"
                )}
              />
              <p className="text-sm font-medium text-foreground">
                {isDragActive ? "Drop files here" : "Drag files here or click to browse"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Images, PDFs, videos, and text files
              </p>
            </div>
          )}

          {/* File list */}
          {files.length > 0 && (
            <div className="space-y-2">
              {files.map((file, i) => (
                <FilePreview
                  key={`${file.name}-${i}`}
                  file={file}
                  onRemove={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                />
              ))}
            </div>
          )}
        </div>

        {/* Submit */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting} className="min-w-[120px]">
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {isUploading ? "Uploading…" : "Submitting…"}
              </>
            ) : (
              "Submit ticket"
            )}
          </Button>
        </div>
      </form>
    </Form>
  )
}
