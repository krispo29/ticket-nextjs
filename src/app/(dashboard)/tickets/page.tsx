// app/(dashboard)/tickets/page.tsx
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { listTickets } from "@/actions/ticket.actions"
import { TicketList } from "@/components/tickets/TicketList"
import { headers } from "next/headers"

export const metadata = { title: "Tickets" }

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string
    priority?: string
    category?: string
    assignedToMe?: string
    search?: string
    page?: string
    projectId?: string
  }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/login")

  const params = await searchParams
  const page = Number(params.page) || 1

  const result = await listTickets({
    page,
    pageSize: 20,
    status: params.status as any,
    priority: params.priority as any,
    category: params.category as any,
    assignedToMe: params.assignedToMe === "true",
    search: params.search,
    projectId: params.projectId,
    orderBy: "createdAt",
    orderDir: "desc",
  })

  if (!result.success) {
    return (
      <div className="container mx-auto py-8 px-4">
        <p className="text-destructive">{result.error}</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <TicketList
        initialTickets={result.data.tickets as any}
        initialTotal={result.data.total}
        initialPage={result.data.page}
        pageSize={result.data.pageSize}
        userRole={session.user.role as any}
        currentUserId={session.user.id}
      />
    </div>
  )
}
