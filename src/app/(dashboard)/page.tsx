// app/(dashboard)/page.tsx  —  Dashboard Overview (Server Component)
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { tickets, ticketComments, ticketHistory, users } from "@/lib/db/schema"
import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm"
import { headers } from "next/headers"
import { subDays, startOfDay, format, eachDayOfInterval } from "date-fns"

import { DashboardClient } from "@/components/dashboard/DashboardClient"

// ─── Data Fetching ────────────────────────────────────────────────────────────

async function getDashboardData(orgId: string, userId: string, role: "admin" | "agent" | "client") {
  const now = new Date()
  const todayStart = startOfDay(now)
  const sevenDaysAgo = subDays(todayStart, 6)
  const thirtyDaysAgo = subDays(todayStart, 29)
  const prevPeriodStart = subDays(thirtyDaysAgo, 30)

  // ─── Ticket counts by status ───────────────────────────────────────────────
  const statusCounts = await db
    .select({ status: tickets.status, count: count() })
    .from(tickets)
    .where(
      role === "client"
        ? and(eq(tickets.createdById, userId))
        : sql`1=1`
    )
    .groupBy(tickets.status)

  const statusMap = Object.fromEntries(statusCounts.map((r) => [r.status, r.count]))

  // ─── Priority breakdown ────────────────────────────────────────────────────
  const priorityCounts = await db
    .select({ priority: tickets.priority, count: count() })
    .from(tickets)
    .where(
      and(
        inArray(tickets.status, ["open", "in_progress", "on_hold", "in_review"]),
        role === "client" ? eq(tickets.createdById, userId) : sql`1=1`
      )
    )
    .groupBy(tickets.priority)

  // ─── Tickets created per day (last 7 days) ─────────────────────────────────
  const dailyCreated = await db
    .select({
      day: sql<string>`DATE(${tickets.createdAt})`,
      count: count(),
    })
    .from(tickets)
    .where(gte(tickets.createdAt, sevenDaysAgo))
    .groupBy(sql`DATE(${tickets.createdAt})`)
    .orderBy(sql`DATE(${tickets.createdAt})`)

  const days = eachDayOfInterval({ start: sevenDaysAgo, end: todayStart })
  const dailyMap = Object.fromEntries(dailyCreated.map((r) => [r.day, r.count]))
  const sparklineData = days.map((d) => ({
    date: format(d, "MMM d"),
    count: dailyMap[format(d, "yyyy-MM-dd")] ?? 0,
  }))

  // ─── Period-over-period (last 30 vs prior 30) ──────────────────────────────
  const [thisMonthTotal] = await db
    .select({ count: count() })
    .from(tickets)
    .where(gte(tickets.createdAt, thirtyDaysAgo))
  const [prevMonthTotal] = await db
    .select({ count: count() })
    .from(tickets)
    .where(and(gte(tickets.createdAt, prevPeriodStart), lt(tickets.createdAt, thirtyDaysAgo)))

  const trend =
    prevMonthTotal.count === 0
      ? null
      : ((thisMonthTotal.count - prevMonthTotal.count) / prevMonthTotal.count) * 100

  // ─── Avg resolution time (last 30 days, resolved tickets) ─────────────────
  const resolvedTickets = await db
    .select({
      avgHours: sql<number>`
        EXTRACT(EPOCH FROM AVG(${tickets.resolvedAt} - ${tickets.createdAt})) / 3600
      `,
    })
    .from(tickets)
    .where(
      and(
        eq(tickets.status, "resolved"),
        gte(tickets.resolvedAt, thirtyDaysAgo)
      )
    )
  const avgResolutionHours = resolvedTickets[0]?.avgHours ?? null

  // ─── Overdue tickets (open, past due date) ─────────────────────────────────
  const [overdueResult] = await db
    .select({ count: count() })
    .from(tickets)
    .where(
      and(
        inArray(tickets.status, ["open", "in_progress", "on_hold"]),
        lt(tickets.dueDate, now),
        role === "client" ? eq(tickets.createdById, userId) : sql`1=1`
      )
    )

  // ─── Recent activity (last 10 history entries — agents/admins only) ────────
  const recentActivity = role !== "client"
    ? await db.query.ticketHistory.findMany({
        orderBy: [desc(ticketHistory.changedAt)],
        limit: 10,
        with: {
          ticket: { columns: { id: true, ticketNumber: true, title: true } },
          changedBy: { columns: { id: true, name: true, image: true } },
        },
      })
    : []

  // ─── Unresolved by assignee (agents/admins only) ──────────────────────────
  const assigneeBreakdown = role !== "client"
    ? await db
        .select({
          userId: users.id,
          name: users.name,
          image: users.image,
          count: count(tickets.id),
        })
        .from(users)
        .leftJoin(
          db
            .select({ assigneeId: sql<string>`user_id`, ticketId: sql<string>`ticket_id` })
            .from(sql`ticket_assignments`)
            .as("ta"),
          eq(users.id, sql`ta.assignee_id`)
        )
        .leftJoin(
          tickets,
          and(
            eq(tickets.id, sql`ta.ticket_id`),
            inArray(tickets.status, ["open", "in_progress", "on_hold", "in_review"])
          )
        )
        .where(and(eq(users.orgId, orgId), inArray(users.role, ["agent", "admin"])))
        .groupBy(users.id, users.name, users.image)
        .orderBy(desc(count(tickets.id)))
        .limit(8)
    : []

  return {
    statusMap,
    priorityCounts: Object.fromEntries(priorityCounts.map((r) => [r.priority, r.count])),
    sparklineData,
    trend,
    thisMonthTotal: thisMonthTotal.count,
    avgResolutionHours,
    overdueCount: overdueResult.count,
    recentActivity,
    assigneeBreakdown,
  }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export const metadata = { title: "Dashboard" }

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/login")

  const { user } = session
  const data = await getDashboardData(user.orgId, user.id, user.role as "admin" | "agent" | "client")

  return (
    <DashboardClient
      data={data}
      userRole={user.role as "admin" | "agent" | "client"}
      userName={user.name}
    />
  )
}
