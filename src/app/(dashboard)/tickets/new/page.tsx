// app/(dashboard)/tickets/new/page.tsx
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { eq, and } from "drizzle-orm"
import { projects } from "@/lib/db/schema"
import { TicketForm } from "@/components/tickets/TicketForm"
import { headers } from "next/headers"

export const metadata = { title: "New Ticket" }

export default async function NewTicketPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; parentTicketId?: string; parentTicketNumber?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/login")

  const params = await searchParams

  // Fetch projects for this org
  const userProjects = await db.query.projects.findMany({
    where: and(
      eq(projects.orgId, session.user.orgId),
      eq(projects.isArchived, false)
    ),
    columns: { id: true, name: true, slug: true },
    orderBy: (p) => [p.name],
  })

  if (userProjects.length === 0) {
    redirect("/projects?error=no-projects")
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="mb-8 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Submit a ticket</h1>
        <p className="text-sm text-muted-foreground">
          Describe your issue and we'll get back to you as soon as possible.
        </p>
      </div>
      <TicketForm
        projects={userProjects}
        defaultProjectId={params.projectId}
        parentTicketId={params.parentTicketId}
        parentTicketNumber={params.parentTicketNumber}
      />
    </div>
  )
}
