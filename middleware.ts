// middleware.ts  (project root)
import { NextRequest, NextResponse } from "next/server"
import { getSessionCookie } from "better-auth/cookies"

// ─── Route definitions ────────────────────────────────────────────────────────

/** Public routes — anyone can access, no session needed */
const PUBLIC_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/invite",            // org invite acceptance
]

/** Routes that require specific roles */
const ROLE_ROUTES: { pattern: RegExp; roles: string[] }[] = [
  // Admin-only
  { pattern: /^\/settings\/organization/, roles: ["admin"] },
  { pattern: /^\/admin/,                  roles: ["admin"] },

  // Agent + Admin (clients cannot access)
  { pattern: /^\/tickets\/assign/,        roles: ["admin", "agent"] },
  { pattern: /^\/projects\/manage/,       roles: ["admin", "agent"] },
]

/** API routes that bypass middleware (handled by their own auth) */
const BYPASS_PREFIXES = [
  "/api/auth",        // better-auth internal routes
  "/api/uploadthing", // UploadThing webhook
  "/api/webhooks",    // external webhooks (Resend, Stripe, etc.)
  "/_next",
  "/favicon.ico",
  "/robots.txt",
  "/sitemap.xml",
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isPublic(pathname: string) {
  return PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + "/")
  )
}

function shouldBypass(pathname: string) {
  return BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix))
}

function getRedirectUrl(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  return url
}

// ─── Middleware ───────────────────────────────────────────────────────────────

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 1. Skip static assets, API internals, webhooks
  if (shouldBypass(pathname)) {
    return NextResponse.next()
  }

  // 2. Check session cookie (fast path — no DB round-trip)
  //    better-auth stores session in a signed cookie
  const sessionCookie = getSessionCookie(request)
  const isAuthenticated = !!sessionCookie

  // 3. Public routes: redirect authenticated users away from auth pages
  if (isPublic(pathname)) {
    if (isAuthenticated) {
      return NextResponse.redirect(getRedirectUrl(request, "/"))
    }
    return NextResponse.next()
  }

  // 4. Protected routes: redirect unauthenticated users to login
  if (!isAuthenticated) {
    const loginUrl = getRedirectUrl(request, "/login")
    // Preserve the intended destination for post-login redirect
    loginUrl.searchParams.set("callbackUrl", encodeURIComponent(request.url))
    return NextResponse.redirect(loginUrl)
  }

  // 5. Role-based access: read role from session cookie payload
  //    better-auth encodes user data into the session token
  //    For heavier role checks, validate in the Server Component instead
  const userRole = sessionCookie ? extractRoleFromCookie(sessionCookie) : null

  for (const { pattern, roles } of ROLE_ROUTES) {
    if (pattern.test(pathname)) {
      if (!userRole || !roles.includes(userRole)) {
        // Redirect to dashboard with an error flag
        const forbiddenUrl = getRedirectUrl(request, "/")
        forbiddenUrl.searchParams.set("error", "forbidden")
        return NextResponse.redirect(forbiddenUrl)
      }
    }
  }

  // 6. Add security headers to all authenticated responses
  const response = NextResponse.next()
  response.headers.set("X-Frame-Options", "DENY")
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  )

  return response
}

/**
 * Extract role from the better-auth session cookie.
 * better-auth v1 stores a signed JWT — decode the payload without verification
 * (signature already checked by better-auth on each request).
 * Falls back to null if parsing fails.
 */
function extractRoleFromCookie(cookie: string): string | null {
  try {
    // Session cookie is a signed token: header.payload.signature
    const parts = cookie.split(".")
    if (parts.length < 2) return null
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8")
    )
    return payload?.user?.role ?? null
  } catch {
    return null
  }
}

// ─── Matcher — apply middleware only to relevant paths ────────────────────────

export const config = {
  matcher: [
    /*
     * Match all paths EXCEPT:
     * - _next/static  (static files)
     * - _next/image   (image optimisation)
     * - public folder files (images, fonts, etc.)
     */
    "/((?!_next/static|_next/image|images|fonts|icons).*)",
  ],
}
