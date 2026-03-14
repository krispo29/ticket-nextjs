// app/(dashboard)/layout.tsx
import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { notifications, organizations } from "@/lib/db/schema"
import { and, count, desc, eq } from "drizzle-orm"
import { DashboardShell } from "@/components/layout/DashboardShell"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/login")

  // Prefetch notifications for the bell (server-side, no waterfall)
  const [initialNotifs, [{ unreadCount }], org] = await Promise.all([
    db.query.notifications.findMany({
      where: eq(notifications.userId, session.user.id),
      orderBy: [desc(notifications.createdAt)],
      limit: 20,
    }),
    db
      .select({ unreadCount: count() })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, session.user.id),
          eq(notifications.isRead, false)
        )
      ),
    db.query.organizations.findFirst({
      where: eq(organizations.id, session.user.orgId),
      columns: { name: true, logoUrl: true, plan: true },
    }),
  ])

  return (
    <DashboardShell
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
        role: session.user.role as "admin" | "agent" | "client",
      }}
      org={org ?? { name: "My Org", logoUrl: null, plan: "free" }}
      initialNotifications={initialNotifs}
      initialUnreadCount={unreadCount}
    >
      {children}
    </DashboardShell>
  )
}
