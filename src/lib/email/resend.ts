// lib/email/resend.ts
import { Resend } from "resend"

export const resend = new Resend(process.env.RESEND_API_KEY)
const FROM = process.env.EMAIL_FROM ?? "support@yourdomain.com"

type TicketEmailType =
  | "ticket_created"
  | "ticket_assigned"
  | "ticket_status_changed"
  | "ticket_comment_added"
  | "ticket_resolved"
  | "ticket_due_soon"

interface SendTicketEmailParams {
  to: string
  type: TicketEmailType
  ticket: {
    id: string
    ticketNumber: string
    title: string
    status: string
    priority: string
  }
  recipient: { id: string; name: string }
  meta?: Record<string, string>
}

export async function sendTicketEmail({
  to,
  type,
  ticket,
  recipient,
  meta = {},
}: SendTicketEmailParams) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  const ticketUrl = `${baseUrl}/tickets/${ticket.id}`

  const subjects: Record<TicketEmailType, string> = {
    ticket_created: `[${ticket.ticketNumber}] New ticket: ${ticket.title}`,
    ticket_assigned: `[${ticket.ticketNumber}] You've been assigned a ticket`,
    ticket_status_changed: `[${ticket.ticketNumber}] Status updated to ${meta.newStatus ?? ticket.status}`,
    ticket_comment_added: `[${ticket.ticketNumber}] New comment on your ticket`,
    ticket_resolved: `[${ticket.ticketNumber}] Your ticket has been resolved`,
    ticket_due_soon: `[${ticket.ticketNumber}] Ticket due in 24 hours`,
  }

  const bodies: Record<TicketEmailType, string> = {
    ticket_created: `
      <p>Hi ${recipient.name},</p>
      <p>A new ticket has been submitted: <strong>${ticket.title}</strong></p>
      <p>Priority: <strong>${ticket.priority}</strong></p>
      <p><a href="${ticketUrl}">View ticket</a></p>
    `,
    ticket_assigned: `
      <p>Hi ${recipient.name},</p>
      <p>You have been assigned to ticket <strong>${ticket.ticketNumber}: ${ticket.title}</strong></p>
      ${meta.assignedByName ? `<p>Assigned by: ${meta.assignedByName}</p>` : ""}
      <p><a href="${ticketUrl}">View ticket</a></p>
    `,
    ticket_status_changed: `
      <p>Hi ${recipient.name},</p>
      <p>The status of <strong>${ticket.ticketNumber}</strong> has been updated to <strong>${meta.newStatus}</strong></p>
      ${meta.changedByName ? `<p>Changed by: ${meta.changedByName}</p>` : ""}
      <p><a href="${ticketUrl}">View ticket</a></p>
    `,
    ticket_comment_added: `
      <p>Hi ${recipient.name},</p>
      <p>A new comment was added to <strong>${ticket.ticketNumber}</strong>:</p>
      <blockquote>${meta.commentBody ?? ""}</blockquote>
      <p><a href="${ticketUrl}">View ticket</a></p>
    `,
    ticket_resolved: `
      <p>Hi ${recipient.name},</p>
      <p>Your ticket <strong>${ticket.ticketNumber}: ${ticket.title}</strong> has been resolved.</p>
      <p><a href="${ticketUrl}">View ticket</a></p>
    `,
    ticket_due_soon: `
      <p>Hi ${recipient.name},</p>
      <p>Ticket <strong>${ticket.ticketNumber}: ${ticket.title}</strong> is due in 24 hours.</p>
      <p><a href="${ticketUrl}">View ticket</a></p>
    `,
  }

  await resend.emails.send({
    from: FROM,
    to,
    subject: subjects[type],
    html: `<!DOCTYPE html><html><body style="font-family:sans-serif;color:#1a1a1a;">${bodies[type]}</body></html>`,
  })
}
