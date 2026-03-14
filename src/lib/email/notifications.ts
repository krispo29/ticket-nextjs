import { resend } from "./resend";

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({ to, subject, html }: EmailOptions) {
  try {
    const { data, error } = await resend.emails.send({
      from: process.env.EMAIL_FROM || "noreply@yourdomain.com",
      to,
      subject,
      html,
    });

    if (error) {
      console.error("Failed to send email:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Failed to send email:", error);
    return { success: false, error };
  }
}

export async function sendTicketCreatedEmail({
  to,
  ticketNumber,
  title,
  recipientName,
}: {
  to: string;
  ticketNumber: string;
  title: string;
  recipientName: string;
}) {
  const html = `
    <h1>Ticket Created: ${ticketNumber}</h1>
    <p>Hi ${recipientName},</p>
    <p>Your ticket has been created successfully.</p>
    <p><strong>Ticket Number:</strong> ${ticketNumber}</p>
    <p><strong>Title:</strong> ${title}</p>
    <p>We'll get back to you as soon as possible.</p>
  `;

  return sendEmail({
    to,
    subject: `Ticket Created - ${ticketNumber}`,
    html,
  });
}

export async function sendTicketAssignedEmail({
  to,
  ticketNumber,
  title,
  agentName,
}: {
  to: string;
  ticketNumber: string;
  title: string;
  agentName: string;
}) {
  const html = `
    <h1>Ticket Assigned: ${ticketNumber}</h1>
    <p>Hi ${agentName},</p>
    <p>You have been assigned to a new ticket.</p>
    <p><strong>Ticket Number:</strong> ${ticketNumber}</p>
    <p><strong>Title:</strong> ${title}</p>
    <p>Please review and take action as needed.</p>
  `;

  return sendEmail({
    to,
    subject: `Ticket Assigned - ${ticketNumber}`,
    html,
  });
}

export async function sendStatusChangedEmail({
  to,
  ticketNumber,
  title,
  oldStatus,
  newStatus,
  recipientName,
}: {
  to: string;
  ticketNumber: string;
  title: string;
  oldStatus: string;
  newStatus: string;
  recipientName: string;
}) {
  const html = `
    <h1>Ticket Status Updated: ${ticketNumber}</h1>
    <p>Hi ${recipientName},</p>
    <p>The status of your ticket has been updated.</p>
    <p><strong>Ticket Number:</strong> ${ticketNumber}</p>
    <p><strong>Title:</strong> ${title}</p>
    <p><strong>Status:</strong> ${oldStatus} → ${newStatus}</p>
  `;

  return sendEmail({
    to,
    subject: `Ticket Status Updated - ${ticketNumber}`,
    html,
  });
}

export async function sendNewCommentEmail({
  to,
  ticketNumber,
  title,
  commenterName,
}: {
  to: string;
  ticketNumber: string;
  title: string;
  commenterName: string;
}) {
  const html = `
    <h1>New Comment on Ticket: ${ticketNumber}</h1>
    <p>Hi,</p>
    <p>${commenterName} has added a new comment to your ticket.</p>
    <p><strong>Ticket Number:</strong> ${ticketNumber}</p>
    <p><strong>Title:</strong> ${title}</p>
    <p>Please log in to view the comment.</p>
  `;

  return sendEmail({
    to,
    subject: `New Comment - ${ticketNumber}`,
    html,
  });
}

export async function sendTicketResolvedEmail({
  to,
  ticketNumber,
  title,
  recipientName,
}: {
  to: string;
  ticketNumber: string;
  title: string;
  recipientName: string;
}) {
  const html = `
    <h1>Ticket Resolved: ${ticketNumber}</h1>
    <p>Hi ${recipientName},</p>
    <p>Your ticket has been resolved.</p>
    <p><strong>Ticket Number:</strong> ${ticketNumber}</p>
    <p><strong>Title:</strong> ${title}</p>
    <p>If you need further assistance, please don't hesitate to reach out.</p>
  `;

  return sendEmail({
    to,
    subject: `Ticket Resolved - ${ticketNumber}`,
    html,
  });
}

export async function sendDueDateReminderEmail({
  to,
  ticketNumber,
  title,
  dueDate,
  agentName,
}: {
  to: string;
  ticketNumber: string;
  title: string;
  dueDate: string;
  agentName: string;
}) {
  const html = `
    <h1>Ticket Due Soon: ${ticketNumber}</h1>
    <p>Hi ${agentName},</p>
    <p>This is a reminder that the following ticket is due within 24 hours.</p>
    <p><strong>Ticket Number:</strong> ${ticketNumber}</p>
    <p><strong>Title:</strong> ${title}</p>
    <p><strong>Due Date:</strong> ${dueDate}</p>
    <p>Please ensure timely completion.</p>
  `;

  return sendEmail({
    to,
    subject: `Ticket Due Soon - ${ticketNumber}`,
    html,
  });
}
