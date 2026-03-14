// components/settings/SettingsClient.tsx
"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
  Bell,
  Building2,
  Camera,
  Check,
  ChevronRight,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  User,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { format } from "date-fns"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { useUploadThing } from "@/lib/uploadthing/client"

// ─── Types ────────────────────────────────────────────────────────────────────

type UserRole = "admin" | "agent" | "client"

interface SettingsUser {
  id: string
  name: string
  email: string
  image?: string | null
  role: UserRole
  createdAt: Date | string
}

interface SettingsOrg {
  id: string
  name: string
  slug: string
  plan: string
  logoUrl?: string | null
  settings?: {
    allowClientRegistration?: boolean
    requireEmailVerification?: boolean
    defaultAssigneeId?: string
  } | null
}

interface SettingsClientProps {
  user: SettingsUser
  org: SettingsOrg
  defaultTab?: string
}

// ─── Validation Schemas ───────────────────────────────────────────────────────

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
})

const orgSchema = z.object({
  name: z.string().min(2, "Organization name is too short").max(255),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers, and hyphens"),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Must contain an uppercase letter")
      .regex(/[0-9]/, "Must contain a number"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  })

// ─── Sidebar nav items ────────────────────────────────────────────────────────

const NAV_ITEMS = [
  { id: "profile",       label: "Profile",       icon: User,      roles: ["admin", "agent", "client"] as UserRole[] },
  { id: "organization",  label: "Organization",  icon: Building2, roles: ["admin"] as UserRole[] },
  { id: "notifications", label: "Notifications", icon: Bell,      roles: ["admin", "agent", "client"] as UserRole[] },
  { id: "security",      label: "Security",      icon: Shield,    roles: ["admin", "agent", "client"] as UserRole[] },
] as const

type TabId = (typeof NAV_ITEMS)[number]["id"]

// ─── Reusable section wrapper ─────────────────────────────────────────────────

function SettingSection({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-6 md:grid-cols-[200px_1fr]">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

// ─── Notification toggle row ──────────────────────────────────────────────────

function NotifRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-border px-4 py-3">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} className="flex-shrink-0 mt-0.5" />
    </div>
  )
}

// ─── Toast helper (replace with sonner/react-hot-toast in real app) ───────────

function useToast() {
  const [msg, setMsg] = useState<{ text: string; type: "success" | "error" } | null>(null)
  const show = (text: string, type: "success" | "error" = "success") => {
    setMsg({ text, type })
    setTimeout(() => setMsg(null), 3000)
  }
  return { msg, show }
}

// ─── Profile Tab ──────────────────────────────────────────────────────────────

function ProfileTab({ user }: { user: SettingsUser }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [avatarUrl, setAvatarUrl] = useState(user.image ?? "")
  const [isUploading, setIsUploading] = useState(false)
  const { msg, show } = useToast()

  const { startUpload } = useUploadThing("userAvatar", {
    onClientUploadComplete: (res) => {
      setAvatarUrl(res[0].url)
      setIsUploading(false)
      show("Avatar updated")
      router.refresh()
    },
    onUploadError: () => {
      setIsUploading(false)
      show("Upload failed", "error")
    },
  })

  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, email: user.email },
  })

  async function onSubmit(values: z.infer<typeof profileSchema>) {
    startTransition(async () => {
      // Call your updateProfile server action here
      // const result = await updateProfile(values)
      show("Profile saved")
      router.refresh()
    })
  }

  const initials = user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
  const roleColors: Record<UserRole, string> = {
    admin: "bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-950 dark:text-violet-300",
    agent: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300",
    client: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400",
  }

  return (
    <div className="space-y-8">
      {msg && (
        <Alert variant={msg.type === "error" ? "destructive" : "default"} className="py-2">
          <AlertDescription className="text-sm">{msg.text}</AlertDescription>
        </Alert>
      )}

      {/* Avatar */}
      <SettingSection title="Avatar" description="Click to upload a new profile photo.">
        <div className="flex items-center gap-5">
          <div className="relative">
            <Avatar className="h-20 w-20 text-xl">
              <AvatarImage src={avatarUrl} />
              <AvatarFallback className="font-semibold">{initials}</AvatarFallback>
            </Avatar>
            <label
              htmlFor="avatar-upload"
              className={cn(
                "absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity hover:opacity-100",
                isUploading && "opacity-100 cursor-not-allowed"
              )}
            >
              {isUploading ? (
                <Loader2 className="h-5 w-5 animate-spin text-white" />
              ) : (
                <Camera className="h-5 w-5 text-white" />
              )}
              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={isUploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setIsUploading(true)
                  await startUpload([file])
                  e.target.value = ""
                }}
              />
            </label>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium">{user.name}</p>
              <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", roleColors[user.role])}>
                {user.role}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{user.email}</p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Member since {format(new Date(user.createdAt), "MMM yyyy")}
            </p>
          </div>
        </div>
      </SettingSection>

      <Separator />

      {/* Profile form */}
      <SettingSection title="Personal info" description="Update your display name and email address.">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Your full name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email address</FormLabel>
                  <FormControl>
                    <Input {...field} type="email" placeholder="you@company.com" />
                  </FormControl>
                  <FormDescription className="text-xs">
                    Changing your email will require re-verification.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                Save changes
              </Button>
            </div>
          </form>
        </Form>
      </SettingSection>

      <Separator />

      {/* Danger zone */}
      <SettingSection title="Danger zone" description="Permanently delete your account and all associated data.">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm">
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete account
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                This action is permanent and cannot be undone. All your tickets, comments, and data
                will be removed immediately.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                Yes, delete my account
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SettingSection>
    </div>
  )
}

// ─── Organization Tab ─────────────────────────────────────────────────────────

function OrganizationTab({ org }: { org: SettingsOrg }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const { msg, show } = useToast()

  const form = useForm({
    resolver: zodResolver(orgSchema),
    defaultValues: { name: org.name, slug: org.slug },
  })

  const [settings, setSettings] = useState({
    allowClientRegistration: org.settings?.allowClientRegistration ?? true,
    requireEmailVerification: org.settings?.requireEmailVerification ?? true,
  })

  async function onSubmit(values: z.infer<typeof orgSchema>) {
    startTransition(async () => {
      // await updateOrganization(values)
      show("Organization updated")
      router.refresh()
    })
  }

  const planBadge: Record<string, string> = {
    free: "bg-slate-100 text-slate-600",
    pro: "bg-blue-100 text-blue-700",
    enterprise: "bg-violet-100 text-violet-700",
  }

  return (
    <div className="space-y-8">
      {msg && (
        <Alert variant={msg.type === "error" ? "destructive" : "default"} className="py-2">
          <AlertDescription>{msg.text}</AlertDescription>
        </Alert>
      )}

      {/* Plan */}
      <SettingSection title="Current plan" description="Your organization's billing plan.">
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/20 px-4 py-3">
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold capitalize", planBadge[org.plan] ?? planBadge.free)}>
            {org.plan}
          </span>
          <span className="text-sm text-muted-foreground">
            {org.plan === "free" ? "Up to 3 projects · 10 GB storage" : "Unlimited projects · 100 GB storage"}
          </span>
          {org.plan === "free" && (
            <Button size="sm" variant="outline" className="ml-auto text-xs">
              Upgrade →
            </Button>
          )}
        </div>
      </SettingSection>

      <Separator />

      {/* Org details form */}
      <SettingSection title="Organization info" description="Update your organization name and URL slug.">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Organization name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Acme Corp" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="slug"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>URL slug</FormLabel>
                  <FormControl>
                    <div className="flex items-center overflow-hidden rounded-md border border-input">
                      <span className="select-none bg-muted px-3 py-2 text-sm text-muted-foreground">
                        app.yourdomain.com/
                      </span>
                      <Input
                        {...field}
                        className="rounded-none border-0 border-l focus-visible:ring-0"
                        placeholder="acme-corp"
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Save changes
              </Button>
            </div>
          </form>
        </Form>
      </SettingSection>

      <Separator />

      {/* Access settings */}
      <SettingSection title="Access settings" description="Control who can join your organization.">
        <div className="space-y-3">
          <NotifRow
            label="Allow client self-registration"
            description="Clients can sign up and join this org without an invite."
            checked={settings.allowClientRegistration}
            onChange={(v) => setSettings((s) => ({ ...s, allowClientRegistration: v }))}
          />
          <NotifRow
            label="Require email verification"
            description="New accounts must verify their email before accessing tickets."
            checked={settings.requireEmailVerification}
            onChange={(v) => setSettings((s) => ({ ...s, requireEmailVerification: v }))}
          />
        </div>
        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={() => {
              startTransition(async () => {
                // await updateOrgSettings(settings)
                show("Settings saved")
              })
            }}
            disabled={isPending}
          >
            {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Save settings
          </Button>
        </div>
      </SettingSection>
    </div>
  )
}

// ─── Notifications Tab ────────────────────────────────────────────────────────

function NotificationsTab() {
  const [isPending, startTransition] = useTransition()
  const { msg, show } = useToast()

  const [prefs, setPrefs] = useState({
    emailOnCreate: true,
    emailOnAssign: true,
    emailOnStatus: true,
    emailOnComment: true,
    emailOnResolve: true,
    emailOnDueSoon: true,
    browserNotifications: false,
  })

  function toggle(key: keyof typeof prefs) {
    setPrefs((p) => ({ ...p, [key]: !p[key] }))
  }

  return (
    <div className="space-y-8">
      {msg && (
        <Alert className="py-2">
          <AlertDescription>{msg.text}</AlertDescription>
        </Alert>
      )}

      {/* Email */}
      <SettingSection
        title="Email notifications"
        description="Choose which events trigger an email to your inbox."
      >
        <div className="space-y-3">
          <NotifRow
            label="New ticket created"
            description="Get notified when a ticket is submitted in your projects."
            checked={prefs.emailOnCreate}
            onChange={() => toggle("emailOnCreate")}
          />
          <NotifRow
            label="Ticket assigned to you"
            description="Receive an email when a ticket is assigned to your account."
            checked={prefs.emailOnAssign}
            onChange={() => toggle("emailOnAssign")}
          />
          <NotifRow
            label="Status changes"
            description="Notify participants when a ticket's status is updated."
            checked={prefs.emailOnStatus}
            onChange={() => toggle("emailOnStatus")}
          />
          <NotifRow
            label="New comments"
            description="Send an email when someone replies to a ticket you're involved in."
            checked={prefs.emailOnComment}
            onChange={() => toggle("emailOnComment")}
          />
          <NotifRow
            label="Ticket resolved"
            description="Notify the reporter when their ticket is marked resolved."
            checked={prefs.emailOnResolve}
            onChange={() => toggle("emailOnResolve")}
          />
          <NotifRow
            label="Due date approaching (24h)"
            description="Remind assignees when a ticket is due within 24 hours."
            checked={prefs.emailOnDueSoon}
            onChange={() => toggle("emailOnDueSoon")}
          />
        </div>
      </SettingSection>

      <Separator />

      {/* Browser */}
      <SettingSection
        title="Browser notifications"
        description="Show desktop push notifications when you have the app open."
      >
        <NotifRow
          label="Enable browser notifications"
          description="You will be prompted to grant notification permission."
          checked={prefs.browserNotifications}
          onChange={async (v) => {
            if (v && "Notification" in window) {
              const perm = await Notification.requestPermission()
              if (perm === "granted") toggle("browserNotifications")
            } else {
              toggle("browserNotifications")
            }
          }}
        />
      </SettingSection>

      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={() =>
            startTransition(async () => {
              // await saveNotificationPrefs(prefs)
              show("Notification preferences saved")
            })
          }
          disabled={isPending}
        >
          {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          Save preferences
        </Button>
      </div>
    </div>
  )
}

// ─── Security Tab ─────────────────────────────────────────────────────────────

function SecurityTab() {
  const [isPending, startTransition] = useTransition()
  const { msg, show } = useToast()
  const router = useRouter()

  const form = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  })

  async function onSubmit(values: z.infer<typeof passwordSchema>) {
    startTransition(async () => {
      // await changePassword(values)
      show("Password updated")
      form.reset()
    })
  }

  // Mock sessions — in real app, fetch from better-auth sessions table
  const sessions = [
    { id: "1", device: "Chrome on macOS", location: "Bangkok, TH", current: true, lastActive: new Date() },
    { id: "2", device: "Safari on iPhone", location: "Bangkok, TH", current: false, lastActive: new Date(Date.now() - 86400000 * 2) },
  ]

  return (
    <div className="space-y-8">
      {msg && (
        <Alert className="py-2">
          <AlertDescription>{msg.text}</AlertDescription>
        </Alert>
      )}

      {/* Change password */}
      <SettingSection
        title="Change password"
        description="Use a strong password with at least 8 characters, one uppercase letter, and one number."
      >
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="currentPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current password</FormLabel>
                  <FormControl>
                    <Input {...field} type="password" autoComplete="current-password" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="newPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>New password</FormLabel>
                  <FormControl>
                    <Input {...field} type="password" autoComplete="new-password" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm new password</FormLabel>
                  <FormControl>
                    <Input {...field} type="password" autoComplete="new-password" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Update password
              </Button>
            </div>
          </form>
        </Form>
      </SettingSection>

      <Separator />

      {/* Active sessions */}
      <SettingSection
        title="Active sessions"
        description="Devices currently signed into your account. Revoke any you don't recognise."
      >
        <div className="space-y-2">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                  <Smartphone className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground">{s.device}</p>
                    {s.current && (
                      <Badge variant="secondary" className="text-xs">Current</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{s.location} · {format(s.lastActive, "PPpp")}</p>
                </div>
              </div>
              {!s.current && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    // await revokeSession(s.id)
                    show("Session revoked")
                  }}
                >
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>
      </SettingSection>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function SettingsClient({
  user,
  org,
  defaultTab = "profile",
}: SettingsClientProps) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<TabId>(defaultTab as TabId)

  const visibleTabs = NAV_ITEMS.filter((item) =>
    item.roles.includes(user.role as UserRole)
  )

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your account and organization settings
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        {/* Sidebar */}
        <nav className="flex flex-col gap-1">
          {visibleTabs.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id)
                  router.push(`/settings?tab=${item.id}`, { scroll: false })
                }}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
                {isActive && <ChevronRight className="ml-auto h-4 w-4 opacity-50" />}
              </button>
            )
          })}
        </nav>

        {/* Content */}
        <div className="rounded-xl border border-border bg-background p-6">
          {activeTab === "profile" && <ProfileTab user={user} />}
          {activeTab === "organization" && <OrganizationTab org={org} />}
          {activeTab === "notifications" && <NotificationsTab />}
          {activeTab === "security" && <SecurityTab />}
        </div>
      </div>
    </div>
  )
}
