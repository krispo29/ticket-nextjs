// app/(dashboard)/tickets/[id]/page.tsx
import { notFound, redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { getTicket } from "@/actions/ticket.actions"
import { db } from "@/lib/db"
import { and, eq, inArray } from "drizzle-orm"
import { users } from "@/lib/db/schema"
import { TicketDetail } from "@/components/tickets/TicketDetail"
import { headers } from "next/headers"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const result = await getTicket(id)
  if (!result.success) return { title: "Ticket" }
  return { title: `${result.data.ticketNumber}: ${result.data.title}` }
}

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/login")

  const result = await getTicket(id)
  if (!result.success) notFound()

  // Fetch available agents for assignment (admin/agent view only)
  let availableAgents: { id: string; name: string; image?: string | null }[] = []
  if (session.user.role !== "client") {
    availableAgents = await db.query.users.findMany({
      where: (u) =>
        and(
          eq(u.orgId, session.user.orgId),
          inArray(u.role, ["agent", "admin"])
        ),
      columns: { id: true, name: true, image: true },
    })
  }

  // Transform the ticket data to match TicketDetail props
  const ticket = result.data as any

  return (
    <TicketDetail
      ticket={{
        ...ticket,
        comments: ticket.comments.map((c: any) => ({
          ...c,
          attachments: c.attachments || [],
        })),
        attachments: ticket.attachments || [],
        history: ticket.history || [],
        subTickets: ticket.subTickets || [],
      }}
      currentUser={{
        id: session.user.id,
        name: session.user.name,
        image: session.user.image,
        role: session.user.role as "admin" | "agent" | "client",
        orgId: session.user.orgId,
      }}
      availableAgents={availableAgents}
    />
  )
}
