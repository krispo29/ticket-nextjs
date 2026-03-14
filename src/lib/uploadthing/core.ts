// lib/uploadthing/core.ts
import { createUploadthing, type FileRouter } from "uploadthing/next"
import { UploadThingError } from "uploadthing/server"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { ticketAttachments, users } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import { headers } from "next/headers"

const f = createUploadthing()

// ─── Auth middleware shared across routes ─────────────────────────────────────

async function requireAuth() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) throw new UploadThingError("Unauthorized")
  return session.user
}

// ─── File Router ──────────────────────────────────────────────────────────────

export const ourFileRouter = {
  // Ticket & comment attachments
  ticketAttachment: f({
    image: { maxFileSize: "16MB", maxFileCount: 10 },
    pdf:   { maxFileSize: "16MB", maxFileCount: 10 },
    video: { maxFileSize: "64MB", maxFileCount: 2 },
    // text covers .txt .md .csv .log etc
    "text/plain": { maxFileSize: "4MB", maxFileCount: 10 },
  })
    .middleware(async () => {
      const user = await requireAuth()
      return { userId: user.id, orgId: user.orgId }
    })
    .onUploadComplete(async ({ metadata, file }) => {
      // Return uploadedBy so the client can store it alongside the key
      return {
        uploadedBy: metadata.userId,
        fileUrl: file.url,
        fileKey: file.key,
        fileName: file.name,
        fileSize: file.size,
      }
    }),

  // Organization / project logo (single image, smaller limit)
  orgLogo: f({
    image: { maxFileSize: "4MB", maxFileCount: 1 },
  })
    .middleware(async () => {
      const user = await requireAuth()
      // Only admins can upload logos
      if (user.role !== "admin") throw new UploadThingError("Only admins can change the org logo")
      return { userId: user.id, orgId: user.orgId }
    })
    .onUploadComplete(async ({ metadata, file }) => {
      return { fileUrl: file.url, uploadedBy: metadata.userId }
    }),

  // User avatar
  userAvatar: f({
    image: { maxFileSize: "4MB", maxFileCount: 1 },
  })
    .middleware(async () => {
      const user = await requireAuth()
      return { userId: user.id }
    })
    .onUploadComplete(async ({ metadata, file }) => {
      // Persist avatar URL immediately
      await db
        .update(users)
        .set({ image: file.url, updatedAt: new Date() })
        .where(eq(users.id, metadata.userId))
      return { fileUrl: file.url }
    }),
} satisfies FileRouter

export type OurFileRouter = typeof ourFileRouter

// ─────────────────────────────────────────────────────────────────────────────
// app/api/uploadthing/route.ts
// ─────────────────────────────────────────────────────────────────────────────
/*
import { createRouteHandler } from "uploadthing/next"
import { ourFileRouter } from "@/lib/uploadthing/core"

export const { GET, POST } = createRouteHandler({
  router: ourFileRouter,
  config: {
    // Optional: custom error handling / logging
    logLevel: process.env.NODE_ENV === "development" ? "debug" : "error",
  },
})
*/

// ─────────────────────────────────────────────────────────────────────────────
// lib/uploadthing/client.ts   ← import this in client components
// ─────────────────────────────────────────────────────────────────────────────
/*
import { generateReactHelpers } from "@uploadthing/react"
import type { OurFileRouter } from "./core"

export const { useUploadThing, uploadFiles } = generateReactHelpers<OurFileRouter>()
*/

// ─────────────────────────────────────────────────────────────────────────────
// app/layout.tsx  — add the NextSSRPlugin once at the root layout
// ─────────────────────────────────────────────────────────────────────────────
/*
import { NextSSRPlugin } from "@uploadthing/react/next-ssr-plugin"
import { extractRouterConfig } from "uploadthing/server"
import { ourFileRouter } from "@/lib/uploadthing/core"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        <NextSSRPlugin routerConfig={extractRouterConfig(ourFileRouter)} />
        {children}
      </body>
    </html>
  )
}
*/
