// actions/ticket.actions.ts
"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import {
  tickets,
  ticketAssignments,
  ticketAttachments,
  ticketHistory,
  projectSequences,
  notifications,
  users,
} from "@/lib/db/schema"
import { auth } from "@/lib/auth"
import { sendTicketEmail } from "@/lib/email/resend"
import {
  createTicketSchema,
  updateTicketSchema,
  updateTicketStatusSchema,
  assignTicketSchema,
  listTicketsSchema,
  type CreateTicketInput,
  type UpdateTicketInput,
  type UpdateTicketStatusInput,
  type AssignTicketInput,
  type ListTicketsInput,
} from "@/lib/validations/ticket.schema"
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"
import { headers } from "next/headers"

// ─── Auth Helper ──────────────────────────────────────────────────────────────

async function getSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error("Unauthorized")
  return session
}

// ─── Action Result Type ───────────────────────────────────────────────────────

type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string }

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Generate ticket number thread-safely using SELECT FOR UPDATE
 * Returns e.g. "PRJ-042"
 */
async function generateTicketNumber(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  projectId: string,
  projectSlug: string
): Promise<{ ticketNumber: string; sequence: number }> {
  // Upsert + lock the sequence row for this project
  const [seq] = await tx
    .insert(projectSequences)
    .values({ projectId, lastSequence: 1 })
    .onConflictDoUpdate({
      target: projectSequences.projectId,
      set: {
        lastSequence: sql`${projectSequences.lastSequence} + 1`,
      },
    })
    .returning()

  const sequence = seq.lastSequence
  const prefix = projectSlug.toUpperCase().slice(0, 6)
  const ticketNumber = `${prefix}-${String(sequence).padStart(3, "0")}`
  return { ticketNumber, sequence }
}

/**
 * Write an audit log entry to ticket_history
 */
async function logHistory(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  {
    ticketId,
    changedById,
    fieldName,
    oldValue,
    newValue,
  }: {
    ticketId: string
    changedById: string
    fieldName: string
    oldValue?: string | null
    newValue?: string | null
  }
) {
  await tx.insert(ticketHistory).values({
    ticketId,
    changedById,
    fieldName,
    oldValue: oldValue ?? null,
    newValue: newValue ?? null,
  })
}

// ─── Create Ticket ────────────────────────────────────────────────────────────

export async function createTicket(
  input: CreateTicketInput
): Promise<ActionResult<{ ticketId: string; ticketNumber: string }>> {
  try {
    const session = await getSession()
    const parsed = createTicketSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message }
    }

    const {
      title,
      description,
      projectId,
      priority = "medium",
      category = "other",
      dueDate,
      tags = [],
      parentTicketId,
      attachmentKeys = [],
    } = parsed.data

    // Verify user has access to this project
    const project = await db.query.projects.findFirst({
      where: (p) =>
        and(
          eq(p.id, projectId),
          eq(p.orgId, session.user.orgId),
          eq(p.isArchived, false)
        ),
    })
    if (!project) return { success: false, error: "Project not found" }

    const result = await db.transaction(async (tx) => {
      // Generate thread-safe ticket number
      const { ticketNumber, sequence } = await generateTicketNumber(
        tx,
        projectId,
        project.slug
      )

      // Insert ticket
      const [ticket] = await tx
        .insert(tickets)
        .values({
          title,
          description,
          projectId,
          priority,
          category,
          dueDate,
          tags,
          parentTicketId,
          ticketNumber,
          projectSequence: sequence,
          createdById: session.user.id,
          status: "open",
        })
        .returning()

      // Link attachments uploaded via UploadThing
      if (attachmentKeys.length > 0) {
        const attachmentRows = attachmentKeys.map((key) => ({
          ticketId: ticket.id,
          uploadedById: session.user.id,
          fileKey: key,
          // UploadThing URL pattern — adjust to your app ID
          fileUrl: `https://utfs.io/f/${key}`,
          fileName: key.split("/").pop() ?? key,
          fileSize: 0, // UploadThing callback should update this
          mimeType: "application/octet-stream",
        }))
        await tx.insert(ticketAttachments).values(attachmentRows)
      }

      // Audit log
      await logHistory(tx, {
        ticketId: ticket.id,
        changedById: session.user.id,
        fieldName: "status",
        oldValue: null,
        newValue: "open",
      })

      return ticket
    })

    // Notify agents/admins in background (non-blocking)
    void notifyTicketCreated(result.id, session.user.id)

    revalidatePath(`/tickets`)
    revalidatePath(`/projects/${projectId}`)

    return {
      success: true,
      data: { ticketId: result.id, ticketNumber: result.ticketNumber },
    }
  } catch (err) {
    console.error("[createTicket]", err)
    return { success: false, error: "Failed to create ticket" }
  }
}

// ─── Update Ticket ────────────────────────────────────────────────────────────

export async function updateTicket(
  input: UpdateTicketInput
): Promise<ActionResult> {
  try {
    const session = await getSession()
    const parsed = updateTicketSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message }
    }

    const { id, ...fields } = parsed.data

    const existing = await db.query.tickets.findFirst({
      where: (t) => eq(t.id, id),
      with: { project: true },
    })
    if (!existing) return { success: false, error: "Ticket not found" }
    if (existing.project.orgId !== session.user.orgId) {
      return { success: false, error: "Unauthorized" }
    }
    // Clients can only edit their own tickets
    if (
      session.user.role === "client" &&
      existing.createdById !== session.user.id
    ) {
      return { success: false, error: "Unauthorized" }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(tickets)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(tickets.id, id))

      // Log every changed field
      const fieldsToTrack = ["title", "description", "priority", "category", "dueDate", "tags"] as const
      for (const field of fieldsToTrack) {
        if (fields[field] !== undefined && fields[field] !== existing[field]) {
          await logHistory(tx, {
            ticketId: id,
            changedById: session.user.id,
            fieldName: field,
            oldValue: String(existing[field] ?? ""),
            newValue: String(fields[field] ?? ""),
          })
        }
      }
    })

    revalidatePath(`/tickets/${id}`)
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[updateTicket]", err)
    return { success: false, error: "Failed to update ticket" }
  }
}

// ─── Update Ticket Status ─────────────────────────────────────────────────────

export async function updateTicketStatus(
  input: UpdateTicketStatusInput
): Promise<ActionResult> {
  try {
    const session = await getSession()
    const parsed = updateTicketStatusSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message }
    }

    const { id, status } = parsed.data

    // Only agents/admins can change status (clients cannot)
    if (session.user.role === "client") {
      return { success: false, error: "Unauthorized: clients cannot change status" }
    }

    const existing = await db.query.tickets.findFirst({
      where: (t) => eq(t.id, id),
      with: {
        project: true,
        createdBy: true,
        assignments: { with: { user: true } },
      },
    })
    if (!existing) return { success: false, error: "Ticket not found" }
    if (existing.project.orgId !== session.user.orgId) {
      return { success: false, error: "Unauthorized" }
    }

    const now = new Date()
    const updatePayload: Partial<typeof tickets.$inferInsert> = {
      status,
      updatedAt: now,
    }
    if (status === "resolved") updatePayload.resolvedAt = now
    if (status === "closed") updatePayload.closedAt = now

    await db.transaction(async (tx) => {
      await tx.update(tickets).set(updatePayload).where(eq(tickets.id, id))

      await logHistory(tx, {
        ticketId: id,
        changedById: session.user.id,
        fieldName: "status",
        oldValue: existing.status,
        newValue: status,
      })
    })

    // Send email notifications
    void notifyStatusChanged({
      ticket: existing,
      newStatus: status,
      changedBy: session.user,
    })

    revalidatePath(`/tickets/${id}`)
    revalidatePath(`/tickets`)
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[updateTicketStatus]", err)
    return { success: false, error: "Failed to update status" }
  }
}

// ─── Assign Ticket ────────────────────────────────────────────────────────────

export async function assignTicket(
  input: AssignTicketInput
): Promise<ActionResult> {
  try {
    const session = await getSession()
    if (session.user.role === "client") {
      return { success: false, error: "Unauthorized" }
    }

    const parsed = assignTicketSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message }
    }

    const { ticketId, userId } = parsed.data

    const [ticket, assignee] = await Promise.all([
      db.query.tickets.findFirst({
        where: (t) => eq(t.id, ticketId),
        with: { project: true },
      }),
      db.query.users.findFirst({ where: (u) => eq(u.id, userId) }),
    ])

    if (!ticket) return { success: false, error: "Ticket not found" }
    if (!assignee) return { success: false, error: "User not found" }
    if (ticket.project.orgId !== session.user.orgId) {
      return { success: false, error: "Unauthorized" }
    }

    await db.transaction(async (tx) => {
      // Upsert assignment (ignore if already assigned)
      await tx
        .insert(ticketAssignments)
        .values({ ticketId, userId, assignedById: session.user.id })
        .onConflictDoNothing()

      await logHistory(tx, {
        ticketId,
        changedById: session.user.id,
        fieldName: "assignee",
        oldValue: null,
        newValue: assignee.name,
      })

      // Move to in_progress if still open
      if (ticket.status === "open") {
        await tx
          .update(tickets)
          .set({ status: "in_progress", updatedAt: new Date() })
          .where(eq(tickets.id, ticketId))

        await logHistory(tx, {
          ticketId,
          changedById: session.user.id,
          fieldName: "status",
          oldValue: "open",
          newValue: "in_progress",
        })
      }
    })

    void notifyTicketAssigned({ ticketId, assignee, assignedBy: session.user })

    revalidatePath(`/tickets/${ticketId}`)
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[assignTicket]", err)
    return { success: false, error: "Failed to assign ticket" }
  }
}

// ─── Unassign Ticket ──────────────────────────────────────────────────────────

export async function unassignTicket(
  ticketId: string,
  userId: string
): Promise<ActionResult> {
  try {
    const session = await getSession()
    if (session.user.role === "client") {
      return { success: false, error: "Unauthorized" }
    }

    await db
      .delete(ticketAssignments)
      .where(
        and(
          eq(ticketAssignments.ticketId, ticketId),
          eq(ticketAssignments.userId, userId)
        )
      )

    await logHistory(null as never, {
      ticketId,
      changedById: session.user.id,
      fieldName: "assignee",
      oldValue: userId,
      newValue: null,
    })

    revalidatePath(`/tickets/${ticketId}`)
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[unassignTicket]", err)
    return { success: false, error: "Failed to unassign ticket" }
  }
}

// ─── List Tickets ─────────────────────────────────────────────────────────────

export async function listTickets(input: ListTicketsInput = { page: 1, pageSize: 20, orderBy: "createdAt", orderDir: "desc" }) {
  try {
    const session = await getSession()
    const parsed = listTicketsSchema.safeParse(input)
    if (!parsed.success) throw new Error(parsed.error.issues[0].message)

    const { projectId, status, priority, category, assignedToMe, search, page, pageSize, orderBy, orderDir } = parsed.data

    const conditions = [
      // Clients only see their own tickets
      session.user.role === "client"
        ? eq(tickets.createdById, session.user.id)
        : undefined,
      projectId ? eq(tickets.projectId, projectId) : undefined,
      status ? eq(tickets.status, status) : undefined,
      priority ? eq(tickets.priority, priority) : undefined,
      category ? eq(tickets.category, category) : undefined,
      search
        ? or(
            ilike(tickets.title, `%${search}%`),
            ilike(tickets.ticketNumber, `%${search}%`)
          )
        : undefined,
    ].filter(Boolean)

    // assignedToMe filter via subquery
    const assignedToMeCondition = assignedToMe
      ? inArray(
          tickets.id,
          db
            .select({ ticketId: ticketAssignments.ticketId })
            .from(ticketAssignments)
            .where(eq(ticketAssignments.userId, session.user.id))
        )
      : undefined

    if (assignedToMeCondition) conditions.push(assignedToMeCondition)

    const [rows, [{ count }]] = await Promise.all([
      db.query.tickets.findMany({
        where: conditions.length ? and(...(conditions as Parameters<typeof and>)) : undefined,
        orderBy: [
          orderDir === "desc"
            ? desc(tickets[orderBy as keyof typeof tickets.$inferSelect] as never)
            : (tickets[orderBy as keyof typeof tickets.$inferSelect] as never),
        ],
        limit: pageSize,
        offset: (page - 1) * pageSize,
        with: {
          createdBy: { columns: { id: true, name: true, image: true } },
          assignments: {
            with: { user: { columns: { id: true, name: true, image: true } } },
          },
          project: { columns: { id: true, name: true, slug: true } },
        },
      }),
      db
        .select({ count: sql<number>`count(*)` })
        .from(tickets)
        .where(conditions.length ? and(...(conditions as Parameters<typeof and>)) : undefined),
    ])

    return {
      success: true as const,
      data: {
        tickets: rows,
        total: Number(count),
        page,
        pageSize,
        pageCount: Math.ceil(Number(count) / pageSize),
      },
    }
  } catch (err) {
    console.error("[listTickets]", err)
    return { success: false as const, error: "Failed to fetch tickets" }
  }
}

// ─── Get Ticket Detail ────────────────────────────────────────────────────────

export async function getTicket(id: string) {
  try {
    const session = await getSession()

    const ticket = await db.query.tickets.findFirst({
      where: (t) => eq(t.id, id),
      with: {
        project: true,
        createdBy: { columns: { id: true, name: true, image: true, email: true } },
        assignments: {
          with: {
            user: { columns: { id: true, name: true, image: true } },
            assignedBy: { columns: { id: true, name: true } },
          },
        },
        comments: {
          orderBy: (c) => [c.createdAt],
          with: {
            user: { columns: { id: true, name: true, image: true, role: true } },
            attachments: true,
          },
        },
        attachments: {
          with: {
            uploadedBy: { columns: { id: true, name: true } },
          },
        },
        history: {
          orderBy: (h) => [desc(h.changedAt)],
          with: { changedBy: { columns: { id: true, name: true } } },
        },
        parentTicket: {
          columns: { id: true, ticketNumber: true, title: true, status: true },
        },
        subTickets: {
          columns: { id: true, ticketNumber: true, title: true, status: true, priority: true },
        },
      },
    })

    if (!ticket) return { success: false as const, error: "Ticket not found" }
    if (ticket.project.orgId !== session.user.orgId) {
      return { success: false as const, error: "Unauthorized" }
    }
    // Clients can only view their own tickets
    if (session.user.role === "client" && ticket.createdById !== session.user.id) {
      return { success: false as const, error: "Unauthorized" }
    }

    // Filter internal comments for clients
    const filteredTicket = {
      ...ticket,
      comments:
        session.user.role === "client"
          ? ticket.comments.filter((c) => !c.isInternal)
          : ticket.comments,
    }

    return { success: true as const, data: filteredTicket }
  } catch (err) {
    console.error("[getTicket]", err)
    return { success: false as const, error: "Failed to fetch ticket" }
  }
}

// ─── Delete Ticket ────────────────────────────────────────────────────────────

export async function deleteTicket(id: string): Promise<ActionResult> {
  try {
    const session = await getSession()
    if (session.user.role === "client") {
      return { success: false, error: "Unauthorized" }
    }

    const ticket = await db.query.tickets.findFirst({
      where: (t) => eq(t.id, id),
      with: { project: true },
    })
    if (!ticket) return { success: false, error: "Ticket not found" }
    if (ticket.project.orgId !== session.user.orgId) {
      return { success: false, error: "Unauthorized" }
    }

    await db.delete(tickets).where(eq(tickets.id, id))

    revalidatePath("/tickets")
    revalidatePath(`/projects/${ticket.projectId}`)
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[deleteTicket]", err)
    return { success: false, error: "Failed to delete ticket" }
  }
}

// ─── Notification Helpers (fire-and-forget) ───────────────────────────────────

async function notifyTicketCreated(ticketId: string, createdById: string) {
  try {
    const ticket = await db.query.tickets.findFirst({
      where: (t) => eq(t.id, ticketId),
      with: { project: { with: { organization: true } }, createdBy: true },
    })
    if (!ticket) return

    // Notify all agents and admins in the org
    const agents = await db.query.users.findMany({
      where: (u) =>
        and(
          eq(u.orgId, ticket.project.orgId),
          inArray(u.role, ["agent", "admin"])
        ),
    })

    await Promise.allSettled(
      agents.map(async (agent) => {
        await db.insert(notifications).values({
          userId: agent.id,
          ticketId,
          type: "ticket_created",
          title: `New ticket: ${ticket.ticketNumber}`,
          body: ticket.title,
        })
        await sendTicketEmail({
          to: agent.email,
          type: "ticket_created",
          ticket,
          recipient: agent,
        })
      })
    )
  } catch (err) {
    console.error("[notifyTicketCreated]", err)
  }
}

async function notifyStatusChanged({
  ticket,
  newStatus,
  changedBy,
}: {
  ticket: Awaited<ReturnType<typeof db.query.tickets.findFirst>> & {
    createdBy: { id: string; name: string; email: string }
    assignments: { user: { id: string; name: string; email: string } }[]
  }
  newStatus: string
  changedBy: { id: string; name: string }
}) {
  if (!ticket) return
  try {
    const recipients = [
      ticket.createdBy,
      ...ticket.assignments.map((a) => a.user),
    ].filter((u, i, arr) => arr.findIndex((x) => x.id === u.id) === i)

    await Promise.allSettled(
      recipients.map(async (recipient) => {
        await db.insert(notifications).values({
          userId: recipient.id,
          ticketId: ticket.id,
          type: "ticket_status_changed",
          title: `${ticket.ticketNumber} status changed to ${newStatus}`,
          body: `Changed by ${changedBy.name}`,
        })
        await sendTicketEmail({
          to: recipient.email,
          type: "ticket_status_changed",
          ticket,
          recipient,
          meta: { newStatus, changedByName: changedBy.name },
        })
      })
    )
  } catch (err) {
    console.error("[notifyStatusChanged]", err)
  }
}

async function notifyTicketAssigned({
  ticketId,
  assignee,
  assignedBy,
}: {
  ticketId: string
  assignee: { id: string; name: string; email: string }
  assignedBy: { id: string; name: string }
}) {
  try {
    const ticket = await db.query.tickets.findFirst({
      where: (t) => eq(t.id, ticketId),
    })
    if (!ticket) return

    await db.insert(notifications).values({
      userId: assignee.id,
      ticketId,
      type: "ticket_assigned",
      title: `You've been assigned to ${ticket.ticketNumber}`,
      body: `Assigned by ${assignedBy.name}`,
    })

    await sendTicketEmail({
      to: assignee.email,
      type: "ticket_assigned",
      ticket,
      recipient: assignee,
      meta: { assignedByName: assignedBy.name },
    })
  } catch (err) {
    console.error("[notifyTicketAssigned]", err)
  }
}
