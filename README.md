# Ticket System

A modern ticket/support management system built with Next.js 15 and the latest technologies.

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Database**: Neon (Serverless PostgreSQL)
- **ORM**: Drizzle ORM
- **Authentication**: Better Auth
- **Styling**: Tailwind CSS + shadcn/ui
- **Form Management**: React Hook Form + Zod
- **File Upload**: Uploadthing
- **Email**: Resend
- **State Management**: Zustand
- **Date Utils**: date-fns

## Features

- ✅ User authentication (email/password)
- ✅ Ticket creation with rich form validation
- ✅ Ticket lifecycle workflow (Open → In Progress → In Review → Resolved → Closed)
- ✅ Role-based access control (Admin, Agent, Client)
- ✅ File attachments support
- ✅ Comments with internal notes (agent only)
- ✅ Email notifications for ticket events
- ✅ Audit history tracking
- ✅ Search and filter tickets

## Getting Started

### Prerequisites

- Node.js 18+
- Neon database account
- Uploadthing account
- Resend account (for emails)

### Installation

1. Clone the repository:
```bash
cd ticket-system
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env.local
```

Edit `.env.local` with your credentials:
- `DATABASE_URL`: Your Neon database connection string
- `BETTER_AUTH_SECRET`: A random secret (at least 32 characters)
- `UPLOADTHING_SECRET` & `UPLOADTHING_APP_ID`: From Uploadthing dashboard
- `RESEND_API_KEY`: From Resend dashboard
- `EMAIL_FROM`: Your verified domain email on Resend

4. Set up the database:
```bash
npm run db:generate
npm run db:migrate
```

5. Run the development server:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the application.

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── (auth)/            # Auth pages (login, register)
│   ├── (dashboard)/       # Dashboard pages
│   │   └── tickets/       # Ticket pages
│   ├── api/               # API routes
│   └── globals.css        # Global styles
├── actions/               # Server actions
│   ├── ticket.actions.ts
│   ├── comment.actions.ts
│   └── project.actions.ts
├── components/            # React components
│   ├── ui/               # shadcn/ui components
│   ├── tickets/          # Ticket-specific components
│   ├── projects/         # Project components
│   └── shared/           # Shared components
├── lib/                  # Utilities and configurations
│   ├── db/              # Database (Drizzle + Neon)
│   ├── auth/            # Authentication (Better Auth)
│   ├── email/           # Email (Resend)
│   ├── uploadthing/     # File upload
│   └── validations/     # Zod schemas
├── stores/              # Zustand stores
│   ├── ticket.store.ts
│   └── ui.store.ts
├── hooks/               # Custom hooks
└── types/               # TypeScript types
```

## Database Schema

The system uses the following main tables:

- `organizations` - Multi-tenant organizations
- `users` - User accounts with roles
- `projects` - Projects within organizations
- `tickets` - Support tickets
- `ticket_comments` - Comments on tickets
- `ticket_assignments` - Agent assignments
- `ticket_attachments` - File attachments
- `ticket_history` - Audit log

## Ticket Lifecycle

```
Open → In Progress → In Review → Resolved → Closed
  ↓         ↓           ↓           ↑
  └──── On Hold ←───────┘           │
                                    └────→ Reopen → Open
```

## Email Notifications

Emails are sent for the following events:

- Ticket created → Client + Admin
- Ticket assigned → Assigned agent
- Status changed → Client + Agent
- New comment → All participants
- Ticket resolved → Client + Admin
- Due date approaching (24h) → Assigned agent

## API Routes

- `/api/auth/*` - Better Auth endpoints
- `/api/uploadthing/*` - File upload endpoints

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run db:generate` - Generate Drizzle migrations
- `npm run db:migrate` - Run database migrations
- `npm run db:studio` - Open Drizzle Studio

## License

MIT
