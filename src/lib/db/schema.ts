// lib/db/schema.ts
import {
  pgTable,
  uuid,
  text,
  varchar,
  timestamp,
  boolean,
  integer,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import { relations, sql } from "drizzle-orm"

// ─── Enums ────────────────────────────────────────────────────────────────────

export const userRoleEnum = pgEnum("user_role", ["admin", "agent", "client"])

export const ticketStatusEnum = pgEnum("ticket_status", [
  "open",
  "in_progress",
  "on_hold",
  "in_review",
  "resolved",
  "closed",
])

export const ticketPriorityEnum = pgEnum("ticket_priority", [
  "low",
  "medium",
  "high",
  "urgent",
])

export const ticketCategoryEnum = pgEnum("ticket_category", [
  "bug",
  "feature",
  "question",
  "billing",
  "other",
])

export const planEnum = pgEnum("plan", ["free", "pro", "enterprise"])

// ─── Organizations ────────────────────────────────────────────────────────────

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    plan: planEnum("plan").notNull().default("free"),
    logoUrl: text("logo_url"),
    settings: jsonb("settings").$type<{
      allowClientRegistration: boolean
      requireEmailVerification: boolean
      defaultAssigneeId?: string
    }>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex("organizations_slug_idx").on(t.slug)]
)

// ─── Users ────────────────────────────────────────────────────────────────────

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: userRoleEnum("role").notNull().default("client"),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("users_email_idx").on(t.email),
    index("users_org_id_idx").on(t.orgId),
  ]
)

// ─── better-auth tables ───────────────────────────────────────────────────────
// better-auth ต้องการ sessions, accounts, verifications

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("sessions_token_idx").on(t.token),
    index("sessions_user_id_idx").on(t.userId),
  ]
)

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    providerId: varchar("provider_id", { length: 100 }).notNull(),
    accountId: text("account_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    idToken: text("id_token"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)]
)

export const verifications = pgTable("verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
})

// ─── Projects ─────────────────────────────────────────────────────────────────

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    slug: varchar("slug", { length: 100 }).notNull(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    isArchived: boolean("is_archived").notNull().default(false),
    settings: jsonb("settings").$type<{
      defaultPriority: "low" | "medium" | "high" | "urgent"
      defaultAssigneeId?: string
      autoCloseAfterDays?: number
      allowClientAttachments: boolean
    }>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("projects_org_id_idx").on(t.orgId),
    uniqueIndex("projects_slug_org_idx").on(t.slug, t.orgId),
  ]
)

// ─── Tickets ──────────────────────────────────────────────────────────────────

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Auto-generated ticket number per project e.g. "PRJ-042"
    ticketNumber: varchar("ticket_number", { length: 20 }).notNull(),
    title: varchar("title", { length: 500 }).notNull(),
    description: text("description"),
    status: ticketStatusEnum("status").notNull().default("open"),
    priority: ticketPriorityEnum("priority").notNull().default("medium"),
    category: ticketCategoryEnum("category").notNull().default("other"),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id),
    // Sub-ticket support (linked issues)
    parentTicketId: uuid("parent_ticket_id").references((): any => tickets.id),
    dueDate: timestamp("due_date", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    // Tags stored as array
    tags: text("tags").array().notNull().default(sql`ARRAY[]::text[]`),
    // Sequence number per project for ticket_number generation
    projectSequence: integer("project_sequence").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("tickets_project_id_idx").on(t.projectId),
    index("tickets_created_by_idx").on(t.createdById),
    index("tickets_status_idx").on(t.status),
    index("tickets_priority_idx").on(t.priority),
    uniqueIndex("tickets_number_project_idx").on(t.ticketNumber, t.projectId),
  ]
)

// ─── Ticket Assignments ───────────────────────────────────────────────────────

export const ticketAssignments = pgTable(
  "ticket_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assignedById: uuid("assigned_by_id")
      .notNull()
      .references(() => users.id),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("assignments_ticket_id_idx").on(t.ticketId),
    uniqueIndex("assignments_ticket_user_idx").on(t.ticketId, t.userId),
  ]
)

// ─── Ticket Comments ──────────────────────────────────────────────────────────

export const ticketComments = pgTable(
  "ticket_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    body: text("body").notNull(),
    // Internal notes visible to agent/admin only
    isInternal: boolean("is_internal").notNull().default(false),
    // For threading (optional)
    parentCommentId: uuid("parent_comment_id"),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("comments_ticket_id_idx").on(t.ticketId),
    index("comments_user_id_idx").on(t.userId),
  ]
)

// ─── Ticket Attachments ───────────────────────────────────────────────────────

export const ticketAttachments = pgTable(
  "ticket_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    // null = attached to ticket directly, non-null = attached to a comment
    commentId: uuid("comment_id").references(() => ticketComments.id, {
      onDelete: "set null",
    }),
    uploadedById: uuid("uploaded_by_id")
      .notNull()
      .references(() => users.id),
    // UploadThing file key
    fileKey: text("file_key").notNull(),
    fileUrl: text("file_url").notNull(),
    fileName: varchar("file_name", { length: 500 }).notNull(),
    fileSize: integer("file_size").notNull(), // bytes
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("attachments_ticket_id_idx").on(t.ticketId),
    index("attachments_comment_id_idx").on(t.commentId),
  ]
)

// ─── Ticket History (Audit Log) ───────────────────────────────────────────────

export const ticketHistory = pgTable(
  "ticket_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    changedById: uuid("changed_by_id")
      .notNull()
      .references(() => users.id),
    // e.g. "status", "priority", "assignee", "title"
    fieldName: varchar("field_name", { length: 100 }).notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    changedAt: timestamp("changed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("history_ticket_id_idx").on(t.ticketId),
    index("history_changed_at_idx").on(t.changedAt),
  ]
)

// ─── Project Sequence Counter ─────────────────────────────────────────────────
// ใช้สำหรับ generate ticket_number แบบ thread-safe (PRJ-001, PRJ-002, ...)

export const projectSequences = pgTable(
  "project_sequences",
  {
    projectId: uuid("project_id")
      .primaryKey()
      .references(() => projects.id, { onDelete: "cascade" }),
    lastSequence: integer("last_sequence").notNull().default(0),
  }
)

// ─── Notifications ────────────────────────────────────────────────────────────

export const notificationTypeEnum = pgEnum("notification_type", [
  "ticket_created",
  "ticket_assigned",
  "ticket_status_changed",
  "ticket_comment_added",
  "ticket_resolved",
  "ticket_due_soon",
])

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ticketId: uuid("ticket_id").references(() => tickets.id, {
      onDelete: "cascade",
    }),
    type: notificationTypeEnum("type").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body"),
    isRead: boolean("is_read").notNull().default(false),
    emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("notifications_user_id_idx").on(t.userId),
    index("notifications_is_read_idx").on(t.isRead),
  ]
)

// ─── Relations ────────────────────────────────────────────────────────────────

export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  projects: many(projects),
}))

export const usersRelations = relations(users, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [users.orgId],
    references: [organizations.id],
  }),
  createdTickets: many(tickets, { relationName: "createdBy" }),
  assignments: many(ticketAssignments),
  comments: many(ticketComments),
  notifications: many(notifications),
}))

export const projectsRelations = relations(projects, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [projects.orgId],
    references: [organizations.id],
  }),
  tickets: many(tickets),
  sequence: one(projectSequences, {
    fields: [projects.id],
    references: [projectSequences.projectId],
  }),
}))

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  project: one(projects, {
    fields: [tickets.projectId],
    references: [projects.id],
  }),
  createdBy: one(users, {
    fields: [tickets.createdById],
    references: [users.id],
    relationName: "createdBy",
  }),
  parentTicket: one(tickets, {
    fields: [tickets.parentTicketId],
    references: [tickets.id],
    relationName: "parentTicket",
  }),
  subTickets: many(tickets, { relationName: "parentTicket" }),
  assignments: many(ticketAssignments),
  comments: many(ticketComments),
  attachments: many(ticketAttachments),
  history: many(ticketHistory),
  notifications: many(notifications),
}))

export const ticketAssignmentsRelations = relations(
  ticketAssignments,
  ({ one }) => ({
    ticket: one(tickets, {
      fields: [ticketAssignments.ticketId],
      references: [tickets.id],
    }),
    user: one(users, {
      fields: [ticketAssignments.userId],
      references: [users.id],
    }),
    assignedBy: one(users, {
      fields: [ticketAssignments.assignedById],
      references: [users.id],
    }),
  })
)

export const ticketCommentsRelations = relations(
  ticketComments,
  ({ one, many }) => ({
    ticket: one(tickets, {
      fields: [ticketComments.ticketId],
      references: [tickets.id],
    }),
    user: one(users, {
      fields: [ticketComments.userId],
      references: [users.id],
    }),
    attachments: many(ticketAttachments),
  })
)

export const ticketAttachmentsRelations = relations(
  ticketAttachments,
  ({ one }) => ({
    ticket: one(tickets, {
      fields: [ticketAttachments.ticketId],
      references: [tickets.id],
    }),
    comment: one(ticketComments, {
      fields: [ticketAttachments.commentId],
      references: [ticketComments.id],
    }),
    uploadedBy: one(users, {
      fields: [ticketAttachments.uploadedById],
      references: [users.id],
    }),
  })
)

export const ticketHistoryRelations = relations(ticketHistory, ({ one }) => ({
  ticket: one(tickets, {
    fields: [ticketHistory.ticketId],
    references: [tickets.id],
  }),
  changedBy: one(users, {
    fields: [ticketHistory.changedById],
    references: [users.id],
  }),
}))

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
  ticket: one(tickets, {
    fields: [notifications.ticketId],
    references: [tickets.id],
  }),
}))

// ─── Type Exports ─────────────────────────────────────────────────────────────

export type Organization = typeof organizations.$inferSelect
export type NewOrganization = typeof organizations.$inferInsert
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Project = typeof projects.$inferSelect
export type NewProject = typeof projects.$inferInsert
export type Ticket = typeof tickets.$inferSelect
export type NewTicket = typeof tickets.$inferInsert
export type TicketComment = typeof ticketComments.$inferSelect
export type NewTicketComment = typeof ticketComments.$inferInsert
export type TicketAttachment = typeof ticketAttachments.$inferSelect
export type TicketHistory = typeof ticketHistory.$inferSelect
export type Notification = typeof notifications.$inferSelect
