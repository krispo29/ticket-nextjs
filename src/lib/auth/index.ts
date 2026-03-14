// lib/auth/index.ts  —  better-auth server instance
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { db } from "@/lib/db"
import * as schema from "@/lib/db/schema"

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user:         schema.users,
      session:      schema.sessions,
      account:      schema.accounts,
      verification: schema.verifications,
    },
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      const { sendTicketEmail } = await import("@/lib/email/resend")
      await sendTicketEmail({
        to: user.email,
        type: "ticket_resolved",
        ticket: { id: "reset", ticketNumber: "", title: "Password Reset", status: "open", priority: "medium" },
        recipient: { id: user.id, name: user.name },
      })
    },
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge:  60 * 60 * 24,     // refresh if older than 24h
    cookieCache: {
      enabled: true,
      maxAge:  60 * 5, // cache for 5 min (reduces DB reads)
    },
  },

  // Expose role in session so middleware can read it from the cookie
  user: {
    additionalFields: {
      role:  { type: "string", defaultValue: "client" },
      orgId: { type: "string" },
    },
  },
})
