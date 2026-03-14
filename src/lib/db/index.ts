// lib/db/index.ts
import { drizzle } from "drizzle-orm/neon-http"
import { neon } from "@neondatabase/serverless"
import * as schema from "./schema"

const sql = neon(process.env.DATABASE_URL!)

export const db = drizzle(sql, { schema })
export type DB = typeof db

// ─────────────────────────────────────────────────────────────────────────────
// drizzle.config.ts  (project root)
// ─────────────────────────────────────────────────────────────────────────────
/*
import { defineConfig } from "drizzle-kit"

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./lib/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  verbose: true,
  strict: true,
})
*/

// ─────────────────────────────────────────────────────────────────────────────
// lib/auth/index.ts  (better-auth config)
// ─────────────────────────────────────────────────────────────────────────────
/*
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { db } from "@/lib/db"
import * as schema from "@/lib/db/schema"

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
  },
})
*/

// ─────────────────────────────────────────────────────────────────────────────
// .env.local  (required environment variables)
// ─────────────────────────────────────────────────────────────────────────────
/*
DATABASE_URL=postgresql://...@...neon.tech/neondb?sslmode=require
BETTER_AUTH_SECRET=your-secret-here
NEXT_PUBLIC_APP_URL=http://localhost:3000

RESEND_API_KEY=re_...
EMAIL_FROM=support@yourdomain.com

UPLOADTHING_SECRET=sk_live_...
UPLOADTHING_APP_ID=...

# Optional: Google OAuth
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
*/
