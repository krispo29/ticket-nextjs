// scripts/seed.ts
/**
 * Seed the database with realistic demo data.
 *
 * Run:
 *   npx tsx scripts/seed.ts
 *   -- or --
 *   npx ts-node --esm scripts/seed.ts
 *
 * Add to package.json:
 *   "scripts": { "db:seed": "tsx scripts/seed.ts" }
 *
 * Requires:
 *   npm install -D tsx
 */

import { drizzle } from "drizzle-orm/neon-http"
import { neon } from "@neondatabase/serverless"
import * as schema from "@/lib/db/schema"
import { sql } from "drizzle-orm"
import crypto from "node:crypto"

// ─── Bootstrap DB ─────────────────────────────────────────────────────────────

const sqlClient = neon(process.env.DATABASE_URL!)
const db = drizzle(sqlClient, { schema })

// ─── Helpers ──────────────────────────────────────────────────────────────────

const uuid = () => crypto.randomUUID()

function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randomItems<T>(arr: T[], min: number, max: number): T[] {
  const count = Math.floor(Math.random() * (max - min + 1)) + min
  const shuffled = [...arr].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, count)
}

function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 86_400_000)
}

function daysFromNow(n: number): Date {
  return new Date(Date.now() + n * 86_400_000)
}

/** Hash a password using Node crypto (bcrypt not needed for seed) */
async function hashPassword(plain: string): Promise<string> {
  // In real app, better-auth handles hashing. For seed we store a known hash.
  // Use argon2 / bcrypt hash that better-auth accepts.
  // Here we use a pre-hashed value of "password123" using bcrypt cost 10.
  return "$2b$10$YourPreHashedPasswordHere.OrJustUseBetterAuthToCreateUsers"
}

// ─── Seed Data Definitions ────────────────────────────────────────────────────

const TICKET_TITLES = [
  "Cannot login after password reset",
  "Payment not processing on checkout",
  "Export to CSV is missing some columns",
  "Mobile app crashes on iOS 17",
  "Dashboard charts not loading after 6PM",
  "Email notifications arriving 2h late",
  "User invite link expires too quickly",
  "Search results showing outdated data",
  "API rate limit too restrictive for our use case",
  "Two-factor authentication not working",
  "File upload fails for files over 10MB",
  "Report generation times out after 30s",
  "Dark mode toggle not persisting on refresh",
  "Billing invoice shows wrong currency",
  "Webhook events arriving out of order",
  "Performance degradation on large datasets",
  "User profile image not updating",
  "Custom domain SSL certificate error",
  "Bulk import failing silently",
  "Timezone mismatch in scheduled reports",
  "Session expires too quickly",
  "Notification emails going to spam",
  "Pagination breaks on last page",
  "Date picker not supporting future dates",
  "Role permissions not enforced on API",
]

const TICKET_DESCRIPTIONS = [
  "Steps to reproduce:\n1. Navigate to the settings page\n2. Click on the affected feature\n3. Observe the unexpected behavior\n\nExpected: Should work correctly\nActual: Returns an error or behaves unexpectedly\n\nBrowser: Chrome 120, macOS Sonoma",
  "This issue started appearing after the last deployment on Friday. Our team has confirmed it affects all users on the Enterprise plan. We have about 200 users impacted and it's blocking our main workflow.",
  "I've attached screenshots and a screen recording showing the issue. The error message in the console reads: `TypeError: Cannot read property of undefined`. This happens consistently on mobile Safari but not on Chrome.",
  "We need this feature urgently for our Q4 deadline. Our client has been waiting for this fix for 3 weeks and we're at risk of losing the contract if it's not resolved by end of month.",
  "The issue is intermittent — it happens roughly 1 in 5 times. I have not been able to find a consistent reproduction case but our error tracking shows it happening ~50 times per day.",
]

const COMMENT_BODIES = [
  "Thanks for the detailed report! I've reproduced the issue locally and will push a fix to staging by end of day.",
  "Could you share your browser console logs? That would help us narrow down the root cause faster.",
  "We've identified the problem — it was introduced in the v2.4.1 release. Rolling back the change now and will deploy a proper fix tomorrow.",
  "This has been deployed to production. Can you confirm on your end that the issue is resolved?",
  "Just tested on my side and confirmed the fix works. Marking as resolved. Please reopen if you encounter this again.",
  "We'll need some more information to investigate this. Which browser and OS are you using?",
  "Our team will prioritise this in the next sprint. Estimated completion is end of next week.",
  "I'm seeing the same issue on Firefox as well — so it's not browser-specific.",
  "The root cause was a race condition in the auth middleware. We've added proper mutex locking to prevent this going forward.",
  "Escalating this to our infrastructure team. This looks like it might be a load balancer configuration issue.",
]

const INTERNAL_NOTES = [
  "Customer is on Enterprise plan, handle with priority. CC sales team on resolution.",
  "Third time this week from the same account. Consider proactive outreach.",
  "Known issue, tracked in JIRA-4521. Can close as duplicate after confirming with customer.",
  "Infrastructure team already aware — waiting on vendor patch. ETA Thursday.",
]

const TAGS_POOL = [
  "auth", "billing", "api", "mobile", "performance",
  "regression", "urgent-client", "needs-repro", "workaround-available",
  "affects-enterprise", "ui", "data", "export", "notifications", "security",
]

// ─── Main seed function ───────────────────────────────────────────────────────

async function seed() {
  console.log("🌱 Starting seed...")

  // ── 1. Wipe existing data (in dependency order) ───────────────────────────
  console.log("  Clearing existing data...")
  await db.execute(sql`TRUNCATE
    ticket_history, ticket_attachments, ticket_comments,
    ticket_assignments, tickets, project_sequences, projects,
    notifications, verifications, accounts, sessions, users,
    organizations
    RESTART IDENTITY CASCADE`)

  // ── 2. Organization ───────────────────────────────────────────────────────
  console.log("  Creating organization...")
  const [org] = await db
    .insert(schema.organizations)
    .values({
      id: uuid(),
      name: "Acme Corp",
      slug: "acme-corp",
      plan: "pro",
      settings: {
        allowClientRegistration: true,
        requireEmailVerification: false,
      },
    })
    .returning()

  // ── 3. Users ──────────────────────────────────────────────────────────────
  console.log("  Creating users...")

  const adminId   = uuid()
  const agent1Id  = uuid()
  const agent2Id  = uuid()
  const client1Id = uuid()
  const client2Id = uuid()
  const client3Id = uuid()

  const usersData: typeof schema.users.$inferInsert[] = [
    {
      id: adminId,
      name: "Alex Rivera",
      email: "admin@acme.com",
      emailVerified: true,
      role: "admin",
      orgId: org.id,
      image: "https://api.dicebear.com/7.x/avataaars/svg?seed=alex",
    },
    {
      id: agent1Id,
      name: "Sam Chen",
      email: "sam@acme.com",
      emailVerified: true,
      role: "agent",
      orgId: org.id,
      image: "https://api.dicebear.com/7.x/avataaars/svg?seed=sam",
    },
    {
      id: agent2Id,
      name: "Jordan Kim",
      email: "jordan@acme.com",
      emailVerified: true,
      role: "agent",
      orgId: org.id,
      image: "https://api.dicebear.com/7.x/avataaars/svg?seed=jordan",
    },
    {
      id: client1Id,
      name: "Morgan Lee",
      email: "morgan@client.com",
      emailVerified: true,
      role: "client",
      orgId: org.id,
      image: "https://api.dicebear.com/7.x/avataaars/svg?seed=morgan",
    },
    {
      id: client2Id,
      name: "Taylor Swift",
      email: "taylor@startup.io",
      emailVerified: true,
      role: "client",
      orgId: org.id,
    },
    {
      id: client3Id,
      name: "Jamie Diaz",
      email: "jamie@enterprise.co",
      emailVerified: true,
      role: "client",
      orgId: org.id,
    },
  ]

  await db.insert(schema.users).values(usersData)

  // Create accounts (password auth) for all users
  // Password: "password123" — in prod, use better-auth's signup flow
  const accountsData = usersData.map((u) => ({
    id: uuid(),
    userId: u.id!,
    providerId: "credential",
    accountId: u.email,
    password: "$2b$10$K7L1OJ45/4Y2nIvhRVpCe.FSmYzZTEabu/KPGKcMX0lnOkHnGMKSi", // "password123"
  }))
  await db.insert(schema.accounts).values(accountsData)

  // ── 4. Projects ───────────────────────────────────────────────────────────
  console.log("  Creating projects...")

  const project1Id = uuid()
  const project2Id = uuid()
  const project3Id = uuid()

  await db.insert(schema.projects).values([
    {
      id: project1Id,
      name: "Main Platform",
      slug: "main-platform",
      description: "Core product — web app and APIs",
      orgId: org.id,
      settings: {
        defaultPriority: "medium",
        allowClientAttachments: true,
        autoCloseAfterDays: 30,
      },
    },
    {
      id: project2Id,
      name: "Mobile App",
      slug: "mobile-app",
      description: "iOS and Android native apps",
      orgId: org.id,
      settings: {
        defaultPriority: "high",
        allowClientAttachments: true,
      },
    },
    {
      id: project3Id,
      name: "Data & Reports",
      slug: "data-reports",
      description: "Analytics pipeline and reporting tools",
      orgId: org.id,
      isArchived: false,
      settings: {
        defaultPriority: "low",
        allowClientAttachments: false,
      },
    },
  ])

  // Initialise sequence counters
  await db.insert(schema.projectSequences).values([
    { projectId: project1Id, lastSequence: 0 },
    { projectId: project2Id, lastSequence: 0 },
    { projectId: project3Id, lastSequence: 0 },
  ])

  // ── 5. Tickets ────────────────────────────────────────────────────────────
  console.log("  Creating tickets...")

  const statuses: schema.Ticket["status"][] = [
    "open", "open", "open",           // weighted toward open
    "in_progress", "in_progress",
    "on_hold",
    "in_review",
    "resolved", "resolved",
    "closed",
  ]

  const priorities: schema.Ticket["priority"][] = [
    "low", "medium", "medium", "medium", "high", "high", "urgent",
  ]

  const categories: schema.Ticket["category"][] = [
    "bug", "bug", "bug", "feature", "question", "billing", "other",
  ]

  const projectIds = [project1Id, project2Id, project3Id]
  const clientIds  = [client1Id, client2Id, client3Id]
  const agentIds   = [agent1Id, agent2Id, adminId]

  // Sequence counters per project
  const seqCounters: Record<string, number> = {
    [project1Id]: 0,
    [project2Id]: 0,
    [project3Id]: 0,
  }

  const projectSlugs: Record<string, string> = {
    [project1Id]: "MNP",
    [project2Id]: "MOB",
    [project3Id]: "DAT",
  }

  const createdTickets: schema.Ticket[] = []

  for (let i = 0; i < TICKET_TITLES.length; i++) {
    const projectId  = randomItem(projectIds)
    const status     = randomItem(statuses)
    const priority   = randomItem(priorities)
    const category   = randomItem(categories)
    const createdById = randomItem(clientIds)
    const createdDaysAgo = Math.floor(Math.random() * 60)

    seqCounters[projectId]++
    const seq = seqCounters[projectId]
    const prefix = projectSlugs[projectId]
    const ticketNumber = `${prefix}-${String(seq).padStart(3, "0")}`

    const hasDueDate = Math.random() > 0.4
    const dueDate    = hasDueDate
      ? Math.random() > 0.3
        ? daysFromNow(Math.floor(Math.random() * 21) + 1)
        : daysAgo(Math.floor(Math.random() * 10) + 1)   // overdue
      : null

    const resolvedAt = status === "resolved" || status === "closed"
      ? daysAgo(Math.floor(Math.random() * createdDaysAgo))
      : null

    const [ticket] = await db
      .insert(schema.tickets)
      .values({
        id: uuid(),
        ticketNumber,
        projectSequence: seq,
        title: TICKET_TITLES[i],
        description: randomItem(TICKET_DESCRIPTIONS),
        status,
        priority,
        category,
        projectId,
        createdById,
        tags: randomItems(TAGS_POOL, 0, 4),
        dueDate,
        resolvedAt,
        closedAt: status === "closed" ? daysAgo(1) : null,
        createdAt: daysAgo(createdDaysAgo),
        updatedAt: daysAgo(Math.floor(Math.random() * createdDaysAgo)),
      })
      .returning()

    createdTickets.push(ticket)
  }

  // Update project sequence counters to match what we seeded
  for (const [projId, lastSeq] of Object.entries(seqCounters)) {
    await db
      .update(schema.projectSequences)
      .set({ lastSequence: lastSeq })
      .where(sql`project_id = ${projId}`)
  }

  // ── 6. Assignments ────────────────────────────────────────────────────────
  console.log("  Creating assignments...")

  const assignmentData: typeof schema.ticketAssignments.$inferInsert[] = []

  for (const ticket of createdTickets) {
    // ~70% of tickets are assigned
    if (Math.random() > 0.3) {
      const agentCount = Math.random() > 0.8 ? 2 : 1
      const assignees = randomItems(agentIds, agentCount, agentCount)
      for (const agentId of assignees) {
        assignmentData.push({
          id: uuid(),
          ticketId: ticket.id,
          userId: agentId,
          assignedById: adminId,
          assignedAt: new Date(ticket.createdAt.getTime() + Math.random() * 3_600_000),
        })
      }
    }
  }

  if (assignmentData.length > 0) {
    await db.insert(schema.ticketAssignments).values(assignmentData)
  }

  // ── 7. Comments ───────────────────────────────────────────────────────────
  console.log("  Creating comments...")

  const commentData: typeof schema.ticketComments.$inferInsert[] = []

  for (const ticket of createdTickets) {
    const commentCount = Math.floor(Math.random() * 6)
    for (let c = 0; c < commentCount; c++) {
      const isInternal = Math.random() > 0.8
      const authorId   = isInternal ? randomItem(agentIds) : randomItem([...clientIds, ...agentIds])
      commentData.push({
        id: uuid(),
        ticketId: ticket.id,
        userId: authorId,
        body: isInternal ? randomItem(INTERNAL_NOTES) : randomItem(COMMENT_BODIES),
        isInternal,
        createdAt: new Date(
          ticket.createdAt.getTime() + (c + 1) * Math.random() * 86_400_000
        ),
        updatedAt: new Date(),
      })
    }
  }

  if (commentData.length > 0) {
    await db.insert(schema.ticketComments).values(commentData)
  }

  // ── 8. Ticket history ─────────────────────────────────────────────────────
  console.log("  Creating ticket history...")

  const historyData: typeof schema.ticketHistory.$inferInsert[] = []

  for (const ticket of createdTickets) {
    // Creation event
    historyData.push({
      id: uuid(),
      ticketId: ticket.id,
      changedById: ticket.createdById,
      fieldName: "status",
      oldValue: null,
      newValue: "open",
      changedAt: ticket.createdAt,
    })

    // Status transition events (if not open)
    if (ticket.status !== "open") {
      historyData.push({
        id: uuid(),
        ticketId: ticket.id,
        changedById: randomItem(agentIds),
        fieldName: "status",
        oldValue: "open",
        newValue: ticket.status,
        changedAt: new Date(
          ticket.createdAt.getTime() + Math.random() * 7 * 86_400_000
        ),
      })
    }

    // Priority change (~30% of tickets)
    if (Math.random() > 0.7) {
      const oldPriority = randomItem(["low", "medium"])
      historyData.push({
        id: uuid(),
        ticketId: ticket.id,
        changedById: randomItem(agentIds),
        fieldName: "priority",
        oldValue: oldPriority,
        newValue: ticket.priority,
        changedAt: new Date(
          ticket.createdAt.getTime() + Math.random() * 3 * 86_400_000
        ),
      })
    }
  }

  if (historyData.length > 0) {
    await db.insert(schema.ticketHistory).values(historyData)
  }

  // ── 9. Notifications ──────────────────────────────────────────────────────
  console.log("  Creating notifications...")

  const notifData: typeof schema.notifications.$inferInsert[] = []

  // Give agent1 a set of realistic notifications
  for (const ticket of createdTickets.slice(0, 12)) {
    notifData.push({
      id: uuid(),
      userId: agent1Id,
      ticketId: ticket.id,
      type: randomItem([
        "ticket_created",
        "ticket_assigned",
        "ticket_comment_added",
        "ticket_status_changed",
      ]),
      title: `Update on ${ticket.ticketNumber}`,
      body: ticket.title.slice(0, 100),
      isRead: Math.random() > 0.4,
      createdAt: new Date(
        ticket.createdAt.getTime() + Math.random() * 86_400_000
      ),
    })
  }

  // Give admin some notifications
  for (const ticket of createdTickets.slice(0, 6)) {
    notifData.push({
      id: uuid(),
      userId: adminId,
      ticketId: ticket.id,
      type: "ticket_created",
      title: `New ticket: ${ticket.ticketNumber}`,
      body: ticket.title,
      isRead: Math.random() > 0.5,
      createdAt: ticket.createdAt,
    })
  }

  if (notifData.length > 0) {
    await db.insert(schema.notifications).values(notifData)
  }

  // ── 10. Summary ───────────────────────────────────────────────────────────
  console.log("\n✅ Seed complete!\n")
  console.log("  Organizations : 1  (Acme Corp)")
  console.log("  Users         :", usersData.length)
  console.log("  Projects      : 3")
  console.log("  Tickets       :", createdTickets.length)
  console.log("  Assignments   :", assignmentData.length)
  console.log("  Comments      :", commentData.length)
  console.log("  History       :", historyData.length)
  console.log("  Notifications :", notifData.length)
  console.log("\n  Login credentials (all passwords: password123)")
  console.log("  Admin  → admin@acme.com")
  console.log("  Agent  → sam@acme.com / jordan@acme.com")
  console.log("  Client → morgan@client.com / taylor@startup.io / jamie@enterprise.co")
  console.log("")
}

// ─── Run ──────────────────────────────────────────────────────────────────────

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Seed failed:", err)
    process.exit(1)
  })
