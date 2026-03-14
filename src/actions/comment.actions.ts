// actions/comment.actions.ts
"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import {
  ticketComments,
  ticketAttachments,
  ticketHistory,
  notifications,
  tickets,
} from "@/lib/db/schema"
import { auth } from "@/lib/auth"
import { sendTicketEmail } from "@/lib/email/resend"
import {
  createCommentSchema,
  updateCommentSchema,
  deleteCommentSchema,
  type CreateCommentInput,
  type UpdateCommentInput,
} from "@/lib/validations/ticket.schema"
import { and, eq, inArray, ne } from "drizzle-orm"
import { headers } from "next/headers"

// ─── Auth Helper ──────────────────────────────────────────────────────────────

async function getSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new Error("Unauthorized")
  return session
}

type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string }

// ─── Create Comment ───────────────────────────────────────────────────────────

export async function createComment(
  input: CreateCommentInput
): Promise<ActionResult<{ commentId: string }>> {
  try {
    const session = await getSession()
    const parsed = createCommentSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message }
    }

    const { ticketId, body, isInternal = false, attachmentKeys = [] } = parsed.data

    // Clients cannot post internal notes
    if (isInternal && session.user.role === "client") {
      return { success: false, error: "Unauthorized: clients cannot post internal notes" }
    }

    const ticket = await db.query.tickets.findFirst({
      where: (t) => eq(t.id, ticketId),
      with: {
        project: true,
        createdBy: true,
        assignments: { with: { user: true } },
      },
    })

    if (!ticket) return { success: false, error: "Ticket not found" }
    if (ticket.project.orgId !== session.user.orgId) {
      return { success: false, error: "Unauthorized" }
    }
    // Clients can only comment on their own tickets
    if (session.user.role === "client" && ticket.createdById !== session.user.id) {
      return { success: false, error: "Unauthorized" }
    }
    // Cannot comment on closed tickets
    if (ticket.status === "closed") {
      return { success: false, error: "Cannot comment on a closed ticket" }
    }

    const result = await db.transaction(async (tx) => {
      const [comment] = await tx
        .insert(ticketComments)
        .values({
          ticketId,
          userId: session.user.id,
          body,
          isInternal,
        })
        .returning()

      // Link any uploaded attachments to this comment
      if (attachmentKeys.length > 0) {
        const attachmentRows = attachmentKeys.map((key) => ({
          ticketId,
          commentId: comment.id,
          uploadedById: session.user.id,
          fileKey: key,
          fileUrl: `https://utfs.io/f/${key}`,
          fileName: key.split("/").pop() ?? key,
          fileSize: 0,
          mimeType: "application/octet-stream",
        }))
        await tx.insert(ticketAttachments).values(attachmentRows)
      }

      // Bump ticket updatedAt so it surfaces in "recently updated" queries
      await tx
        .update(tickets)
        .set({ updatedAt: new Date() })
        .where(eq(tickets.id, ticketId))

      return comment
    })

    // Notify participants (only for public comments)
    if (!isInternal) {
      void notifyNewComment({ ticket, comment: result, commenterId: session.user.id })
    }

    revalidatePath(`/tickets/${ticketId}`)
    return { success: true, data: { commentId: result.id } }
  } catch (err) {
    console.error("[createComment]", err)
    return { success: false, error: "Failed to create comment" }
  }
}

// ─── Update Comment ───────────────────────────────────────────────────────────

export async function updateComment(
  input: UpdateCommentInput
): Promise<ActionResult> {
  try {
    const session = await getSession()
    const parsed = updateCommentSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message }
    }

    const { id, body } = parsed.data

    const comment = await db.query.ticketComments.findFirst({
      where: (c) => eq(c.id, id),
      with: { ticket: { with: { project: true } } },
    })

    if (!comment) return { success: false, error: "Comment not found" }
    if (comment.ticket.project.orgId !== session.user.orgId) {
      return { success: false, error: "Unauthorized" }
    }
    // Only the comment author or an admin can edit
    if (
      comment.userId !== session.user.id &&
      session.user.role !== "admin"
    ) {
      return { success: false, error: "Unauthorized" }
    }

    await db
      .update(ticketComments)
      .set({ body, editedAt: new Date(), updatedAt: new Date() })
      .where(eq(ticketComments.id, id))

    revalidatePath(`/tickets/${comment.ticketId}`)
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[updateComment]", err)
    return { success: false, error: "Failed to update comment" }
  }
}

// ─── Delete Comment ───────────────────────────────────────────────────────────

export async function deleteComment(id: string): Promise<ActionResult> {
  try {
    const session = await getSession()

    const parsed = deleteCommentSchema.safeParse({ id })
    if (!parsed.success) {
      return { success: false, error: "Invalid comment ID" }
    }

    const comment = await db.query.ticketComments.findFirst({
      where: (c) => eq(c.id, id),
      with: { ticket: { with: { project: true } } },
    })

    if (!comment) return { success: false, error: "Comment not found" }
    if (comment.ticket.project.orgId !== session.user.orgId) {
      return { success: false, error: "Unauthorized" }
    }
    if (
      comment.userId !== session.user.id &&
      session.user.role !== "admin"
    ) {
      return { success: false, error: "Unauthorized" }
    }

    await db.delete(ticketComments).where(eq(ticketComments.id, id))

    revalidatePath(`/tickets/${comment.ticketId}`)
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[deleteComment]", err)
    return { success: false, error: "Failed to delete comment" }
  }
}

// ─── Mark Notifications as Read ──────────────────────────────────────────────

export async function markNotificationsRead(
  notificationIds: string[]
): Promise<ActionResult> {
  try {
    const session = await getSession()

    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          inArray(notifications.id, notificationIds),
          eq(notifications.userId, session.user.id)
        )
      )

    revalidatePath("/")
    return { success: true, data: undefined }
  } catch (err) {
    console.error("[markNotificationsRead]", err)
    return { success: false, error: "Failed to mark notifications as read" }
  }
}

// ─── Notification Helper ──────────────────────────────────────────────────────

async function notifyNewComment({
  ticket,
  comment,
  commenterId,
}: {
  ticket: Awaited<ReturnType<typeof db.query.tickets.findFirst>> & {
    createdBy: { id: string; name: string; email: string }
    assignments: { user: { id: string; name: string; email: string } }[]
  }
  comment: { id: string; body: string }
  commenterId: string
}) {
  if (!ticket) return
  try {
    // Notify all participants except the commenter
    const participants = [
      ticket.createdBy,
      ...ticket.assignments.map((a) => a.user),
    ]
      .filter((u, i, arr) => arr.findIndex((x) => x.id === u.id) === i)
      .filter((u) => u.id !== commenterId)

    await Promise.allSettled(
      participants.map(async (recipient) => {
        await db.insert(notifications).values({
          userId: recipient.id,
          ticketId: ticket.id,
          type: "ticket_comment_added",
          title: `New reply on ${ticket.ticketNumber}`,
          body: comment.body.slice(0, 120),
        })

        await sendTicketEmail({
          to: recipient.email,
          type: "ticket_comment_added",
          ticket,
          recipient,
          meta: { commentBody: comment.body.slice(0, 300) },
        })
      })
    )
  } catch (err) {
    console.error("[notifyNewComment]", err)
  }
}
