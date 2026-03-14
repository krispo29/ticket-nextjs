// lib/validations/ticket.schema.ts
import { z } from "zod"

export const ticketStatusValues = [
  "open",
  "in_progress",
  "on_hold",
  "in_review",
  "resolved",
  "closed",
] as const

export const ticketPriorityValues = ["low", "medium", "high", "urgent"] as const
export const ticketCategoryValues = [
  "bug",
  "feature",
  "question",
  "billing",
  "other",
] as const

// ─── Ticket Schemas ───────────────────────────────────────────────────────────

export const createTicketSchema = z.object({
  title: z
    .string()
    .min(5, "Title must be at least 5 characters")
    .max(500, "Title must be less than 500 characters"),
  description: z.string().max(10000).optional(),
  projectId: z.string().uuid("Invalid project ID"),
  priority: z.enum(ticketPriorityValues),
  category: z.enum(ticketCategoryValues),
  dueDate: z.date().optional().or(z.string().transform((s) => new Date(s)).optional()),
  tags: z.array(z.string().max(50)).max(10),
  parentTicketId: z.string().uuid().optional(),
  attachmentKeys: z.array(z.string()).max(10),
})

export const updateTicketSchema = z.object({
  id: z.string().uuid(),
  title: z
    .string()
    .min(5, "Title must be at least 5 characters")
    .max(500)
    .optional(),
  description: z.string().max(10000).optional(),
  priority: z.enum(ticketPriorityValues).optional(),
  category: z.enum(ticketCategoryValues).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  tags: z.array(z.string().max(50)).max(10).optional(),
})

export const updateTicketStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(ticketStatusValues),
})

export const assignTicketSchema = z.object({
  ticketId: z.string().uuid(),
  userId: z.string().uuid(),
})

export const listTicketsSchema = z.object({
  projectId: z.string().uuid().optional(),
  status: z.enum(ticketStatusValues).optional(),
  priority: z.enum(ticketPriorityValues).optional(),
  category: z.enum(ticketCategoryValues).optional(),
  assignedToMe: z.boolean().optional(),
  search: z.string().max(200).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  orderBy: z.enum(["createdAt", "updatedAt", "priority", "dueDate"]).default("createdAt"),
  orderDir: z.enum(["asc", "desc"]).default("desc"),
})

// ─── Comment Schemas ──────────────────────────────────────────────────────────

export const createCommentSchema = z.object({
  ticketId: z.string().uuid(),
  body: z
    .string()
    .min(1, "Comment cannot be empty")
    .max(10000, "Comment is too long"),
  isInternal: z.boolean(),
  attachmentKeys: z.array(z.string()),
})

export const updateCommentSchema = z.object({
  id: z.string().uuid(),
  body: z.string().min(1).max(10000),
})

export const deleteCommentSchema = z.object({
  id: z.string().uuid(),
})

// ─── Project Schemas ──────────────────────────────────────────────────────────

export const createProjectSchema = z.object({
  name: z.string().min(2).max(255),
  description: z.string().max(1000).optional(),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens"),
  settings: z
    .object({
      defaultPriority: z.enum(ticketPriorityValues).default("medium"),
      defaultAssigneeId: z.string().uuid().optional(),
      autoCloseAfterDays: z.number().int().min(1).max(365).optional(),
      allowClientAttachments: z.boolean().default(true),
    })
    .optional(),
})

// ─── Inferred Types ───────────────────────────────────────────────────────────

export type CreateTicketInput = z.infer<typeof createTicketSchema>
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>
export type UpdateTicketStatusInput = z.infer<typeof updateTicketStatusSchema>
export type AssignTicketInput = z.infer<typeof assignTicketSchema>
export type ListTicketsInput = z.infer<typeof listTicketsSchema>
export type CreateCommentInput = z.infer<typeof createCommentSchema>
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>
export type CreateProjectInput = z.infer<typeof createProjectSchema>
