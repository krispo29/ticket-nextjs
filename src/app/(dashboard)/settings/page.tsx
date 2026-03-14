// app/(dashboard)/settings/page.tsx  — Server Component
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { users, organizations } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { headers } from "next/headers"
import { SettingsClient } from "@/components/settings/SettingsClient"

export const metadata = { title: "Settings" }

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect("/login")

  const { tab } = await searchParams

  const [user, org] = await Promise.all([
    db.query.users.findFirst({
      where: eq(users.id, session.user.id),
      columns: { id: true, name: true, email: true, image: true, role: true, createdAt: true },
    }),
    db.query.organizations.findFirst({
      where: eq(organizations.id, session.user.orgId),
    }),
  ])

  if (!user || !org) redirect("/login")

  return (
    <SettingsClient
      user={user}
      org={org}
      defaultTab={tab ?? "profile"}
    />
  )
}
