# Kwa Mathe

**Kwa Mathe** is an offline-first, white-label restaurant operations Progressive Web App (PWA) built with **Angular 20**, **Supabase**, and **Tailwind CSS**, and configured for deployment on **Cloudflare Workers**.

It streamlines daily restaurant operations from a single responsive interface — covering **digital & printable QR menus**, **waiter order taking**, **live kitchen ticket queues**, **split billing & receipt printing**, **customer ratings**, **team onboarding**, and **owner analytics**.

---

## Table of Contents

1. [Key Features](#key-features)
2. [How It Works (Workflows & Architecture)](#how-it-works-workflows--architecture)
3. [Role-Based Access Control (RBAC)](#role-based-access-control-rbac)
4. [Tech Stack](#tech-stack)
5. [Project Structure](#project-structure)
6. [Getting Started](#getting-started)
   - [Prerequisites](#prerequisites)
   - [1. Install Dependencies](#1-install-dependencies)
   - [2. Set Up Supabase Database & Storage](#2-set-up-supabase-database--storage)
   - [3. Create the Initial Owner Account](#3-create-the-initial-owner-account)
   - [4. Deploy the Staff Management Edge Function](#4-deploy-the-staff-management-edge-function)
   - [5. Configure Frontend Environments](#5-configure-frontend-environments)
   - [6. Run the App Locally](#6-run-the-app-locally)
7. [Database Schema & Storage Buckets](#database-schema--storage-buckets)
8. [Edge Function API (`admin-users`)](#edge-function-api-admin-users)
9. [Offline-First & PWA Capabilities](#offline-first--pwa-capabilities)
10. [Available Scripts](#available-scripts)
11. [Deployment & CI/CD](#deployment--cicd)

---

## Key Features

### Menu & QR Publishing (`/menu`, `/menu/print`)
- **Dynamic QR Code Generation**: Automatically generates a brand-colored QR code linking to the public printable menu (`/menu/print`), with one-click link copying, full-screen QR preview, and PNG download.
- **Public & Printable Customer Menu**: Guests can view `/menu/print` without signing in or print/save it as a clean PDF. Unavailable items are hidden automatically at both the UI and database Row-Level Security (RLS) layers.
- **Catalog Management**: Owners can create, edit, hide/show, and delete dishes with categories, prices (in `KES`), assigned chef/station names, and food photos (up to 5 MB).

### Waiter Order Management (`/orders`)
- **Fast Order Entry**: Capture table number, party size, optional customer name and phone number, assigned waiter (loaded from active, non-leave staff), special notes (allergies/requests), and searchable menu items.
- **Live Status Tracking**: Monitor active tables, view kitchen ETAs in real time, mark `ready` orders as `served`, and jump straight to payment collection.
- **Order History**: Browse and filter recent orders by status with built-in pagination.

### Kitchen Display Queue (`/kitchen`)
- **Focused Ticket Board**: Filter active tickets by `Pending`, `Preparing`, `Ready`, or `All active`.
- **Preparation Controls & ETAs**: View item quantities, station/chef tags, and highlighted customer notes; set or update preparation ETAs (in minutes); and advance tickets (`pending` → `preparing` → `ready`) or cancel pending tickets.

### Flexible Billing, Split Payments & Receipts (`/payments`)
- **Three Bill Modes**:
  - **Whole bill**: Single payer settles the entire table total.
  - **Split equally**: Automatically divides the total across the order's `partySize` with exact cent rounding.
  - **By contribution**: Custom per-person amounts and payment methods, validated to match the order total.
- **Part-by-Part Tracking & Reconciliation**: Mark individual split parts as `paid` with a transaction/cash reference code, then `reconcile` the payment once all parts are settled. Creating a payment on a `served` order automatically marks the order `completed`.
- **Printable Receipts**: Generate and print either a **combined receipt** or **separate per-person split receipts** in a print-ready layout.
- **Payment Methods**: Supports recording **Cash**, **Card**, **M-Pesa**, and **Bank transfer** (*note: non-cash methods are recorded manually for accounting while direct payment gateway APIs are marked "coming soon"*).

### Customer Feedback (`/feedback`)
- **Dual Ratings**: Record 1–5 star ratings separately for **Food (chef)** and **Service (waiter)** alongside customer comments on `served` or `completed` orders.
- **Review Filtering**: Filter historical reviews by star rating and track overall food and service averages.

### Owner Analytics Dashboard (`/dashboard`)
- **At-a-Glance KPIs**: Total and active order counts, paid vs. outstanding revenue (`KES`), and average food and service ratings.
- **Visual Breakdowns**: Doughnut charts (powered by Chart.js) for **Revenue distribution** (`Paid`, `Reconciled`, `Outstanding`, `Failed`) and **Order status distribution**.
- **Top Performers**: Ranked top 5 best-selling menu items by quantity and revenue, plus a live recent orders feed.

### White-Label Branding, Team Admin & Dark Mode (`/settings`)
- **White-Label Theme Engine**: Customize brand name, upload a brand logo (or paste a validated `http(s)` image URL), and pick primary, accent, and background colors with live preview. Colors dynamically compute HSL CSS variables and high-contrast foregrounds across the app and browser `theme-color`.
- **Light & Dark Mode**: System-aware light/dark theme toggle persisted per device.
- **Staff Lifecycle Management**: Invite waiters and chefs via email, switch roles, toggle `On leave`, update employment status (`hired`, `suspended`, `fired`), or soft-delete accounts.

---

## How It Works (Workflows & Architecture)

### System Architecture

```mermaid
flowchart LR
  subgraph Client["Angular 20 PWA (Browser / Installed App)"]
    UI["Standalone Pages & Signals"]
    DS["DataService\n(Cache + Offline Queue)"]
    SW["Angular Service Worker\n(ngsw)"]
    UI --> DS
    SW -. caches assets & API .-> UI
  end

  subgraph Edge["Cloudflare Workers"]
    CF["Static Assets Hosting\n(wrangler)"]
  end

  subgraph Backend["Supabase Backend"]
    Auth["Supabase Auth\n(JWT + app_metadata.role)"]
    DB[("Postgres DB\n+ Row-Level Security")]
    Store["Supabase Storage\n(branding, menu-images)"]
    Fn["Edge Function\n(admin-users)"]
  end

  CF --> Client
  UI --> Auth
  DS --> DB
  UI --> Store
  UI --> Fn
  Fn -- Service Role Key --> Auth
```

### End-to-End Order Lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending : Waiter submits order (/orders)
  pending --> preparing : Chef starts ticket (/kitchen)
  pending --> cancelled : Chef cancels ticket (/kitchen)
  preparing --> ready : Chef marks ready (/kitchen)
  ready --> served : Waiter serves table (/orders)
  served --> completed : Waiter creates payment (/payments)
  completed --> [*]
  cancelled --> [*]
```

---

## Role-Based Access Control (RBAC)

Kwa Mathe enforces permissions at **two layers**: Angular route guards (`authGuard`, `passwordSetGuard`, `roleGuard`) in the browser, and Postgres **Row-Level Security (RLS)** + JWT verification in Supabase.

- **Owner**: Any authenticated user whose `app_metadata.role` is empty/unset.
- **Waiter / Chef**: Invited staff users whose `app_metadata.role` is set to `'waiter'` or `'chef'` by the `admin-users` Edge Function.
- **First-Login Password Enforcement**: Newly invited staff have `user_metadata.must_set_password = true` and are redirected by `passwordSetGuard` to `/set-password` until they set a strong password (>8 characters, ≥2 numbers, ≥1 uppercase letter, ≥1 symbol).

| Area / Route | Public (Unauthenticated) | Chef | Waiter | Owner |
| :--- | :---: | :---: | :---: | :---: |
| Printable Customer Menu (`/menu/print`) | Read available items | Read | Read | Read |
| Home Overview (`/home`) | — | Yes | Yes | Yes (incl. revenue & sync KPIs) |
| Menu & QR (`/menu`) | — | View & share QR | View & share QR | Full CRUD + image upload |
| Kitchen Queue (`/kitchen`) | — | Manage tickets & ETAs | — | Manage tickets & ETAs |
| Orders (`/orders`) | — | — | Create & serve orders | Create & serve orders |
| Payments & Receipts (`/payments`) | — | — | Split, collect & reconcile | Split, collect & reconcile |
| Owner Dashboard (`/dashboard`) | — | — | — | Full analytics |
| Customer Feedback (`/feedback`) | — | *(DB insert allowed)* | *(DB insert allowed)* | Record & view all feedback |
| Settings: Team, Brand, System (`/settings`) | — | — | — | Full admin access |

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Angular 20 (Standalone Components, Signals, Lazy-Loaded Routes) |
| **Styling & UI** | Tailwind CSS 3, `@spartan-ng/brain` theme preset, `tailwindcss-animate`, `@angular/cdk` |
| **Icons & Charts** | `@lucide/angular`, `chart.js` + `ng2-charts` |
| **Utilities** | `qrcode` (QR generation), `luxon`, `clsx`, `rxjs` |
| **Backend & Auth** | Supabase (PostgreSQL, Auth, Storage, Deno Edge Functions) |
| **PWA & Offline** | `@angular/service-worker` + custom `localStorage` cache & mutation sync queue |
| **Hosting & Tooling** | Cloudflare Workers Static Assets (`wrangler`), `pnpm`, ESLint 9, Prettier 3 |

---

## Project Structure

```text
kwa-mathe/
├── public/
│   ├── favicon.ico
│   └── icons/                       # PWA SVG icons (192x192, 512x512)
├── src/
│   ├── app/
│   │   ├── guards/
│   │   │   └── auth.guard.ts        # authGuard, guestGuard, roleGuard, passwordSetGuard
│   │   ├── pages/
│   │   │   ├── dashboard/           # Owner KPIs, Chart.js doughnuts, top items
│   │   │   ├── feedback/            # Food & service ratings and filtered reviews
│   │   │   ├── home/                # Role-aware welcome screen & quick actions
│   │   │   ├── kitchen/             # Chef order queue, status tabs, ETA controls
│   │   │   ├── login/               # Email/password sign-in page
│   │   │   ├── menu/                # Menu CRUD, QR modal & public menu-print page
│   │   │   ├── orders/              # Waiter order builder & active table tracker
│   │   │   ├── payments/            # Whole/equal/contribution billing & receipts
│   │   │   ├── set-password/        # Mandatory first-login strong password setup
│   │   │   ├── settings/            # Team invites, white-label branding, connections
│   │   │   └── shell/               # Responsive sidebar/bottom-nav layout & notices
│   │   ├── services/
│   │   │   ├── auth.service.ts      # Session signals, role helpers, Edge Function client
│   │   │   ├── data.service.ts      # State signals, Supabase CRUD, offline cache & queue
│   │   │   ├── notify.service.ts    # Toast/dropdown notification queue
│   │   │   ├── storage.service.ts   # Validated image uploads to Supabase Storage
│   │   │   ├── supabase.service.ts  # Singleton Supabase JS client
│   │   │   └── theme.service.ts     # Dynamic brand CSS variables & light/dark mode
│   │   ├── ui/                      # Reusable pagination, search-select, theme & PWA prompts
│   │   ├── app.component.ts         # Root component + install prompt mount
│   │   ├── app.config.ts            # Router & production Service Worker registration
│   │   └── app.routes.ts            # Route definitions & role protections
│   ├── common/                      # Shared domain interfaces (Order, Payment, MenuItem, etc.)
│   ├── environments/                # Dev & production Supabase connection configs
│   ├── manifest.webmanifest         # PWA manifest
│   └── styles.scss                  # Global styles & design tokens
├── supabase/
│   ├── config.toml                  # Supabase project & Edge Function config
│   ├── schema.sql                   # Idempotent SQL schema, indexes, RLS & Storage buckets
│   └── functions/
│       └── admin-users/index.ts     # Owner-only Deno Edge Function for staff management
├── angular.json                     # Angular CLI build, serve & lint configuration
├── ngsw-config.json                 # Angular Service Worker caching rules
├── tailwind.config.js               # Tailwind CSS & Spartan UI preset configuration
└── wrangler.json                    # Cloudflare Workers static asset deployment config
```

---

## Getting Started

### Prerequisites

- **Node.js** `v20+`
- **pnpm** (recommended — matches `pnpm-lock.yaml` and `angular.json`; `npm` or `bun` can also run scripts)
- **Supabase CLI** (for applying the database schema and deploying Edge Functions)
- A **Supabase Project** (free tier works great)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Set Up Supabase Database & Storage

Apply `supabase/schema.sql` to your Supabase project. You can either paste the contents of `supabase/schema.sql` into the **Supabase Dashboard → SQL Editor** and click **Run**, or apply it via the Supabase CLI:

```bash
supabase db query --remote=<your-project-ref> --yes -f supabase/schema.sql
```

Because the script is idempotent, it is safe to re-run. It creates all tables, indexes, the `public.is_owner()` helper, RLS policies, and the `branding` and `menu-images` storage buckets.

### 3. Create the Initial Owner Account

Staff accounts are invited from inside the app, while **Owner** accounts are created directly in Supabase Auth:

1. Open your **Supabase Dashboard → Authentication → Users**.
2. Click **Add user → Create new user** and enter the owner's email and password (check **Auto Confirm User**).
3. Leave `app_metadata.role` unset — any user without a `waiter` or `chef` role in `app_metadata` is recognized as an **Owner** by both the app and Postgres RLS.

### 4. Deploy the Staff Management Edge Function

The `admin-users` Edge Function handles inviting staff, listing team members, updating roles/statuses, and soft-deleting users using the server-side service-role key.

1. Set the required Edge Function secrets:

   ```bash
   supabase secrets set \
     APP_URL=https://your-production-domain.example \
     ALLOWED_ORIGINS=http://localhost:4200,https://your-production-domain.example \
     --project-ref <your-project-ref>
   ```

   *(Note: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by Supabase at runtime.)*

2. Deploy the function:

   ```bash
   supabase functions deploy admin-users --project-ref <your-project-ref>
   ```

3. In **Supabase Dashboard → Authentication → URL Configuration**, add `http://localhost:4200/set-password` and `https://your-production-domain.example/set-password` to **Redirect URLs** so staff invite links land on the password setup screen.

### 5. Configure Frontend Environments

Update `src/environments/environment.ts` (development) and `src/environments/environment.production.ts` (production) with your Supabase URL and publishable/anon key:

```ts
export const environment = {
  production: false, // true in environment.production.ts
  supabaseUrl: 'https://<your-project-ref>.supabase.co',
  supabasePublishableKey: 'sb_publishable_...',
  functionsUrl: 'https://<your-project-ref>.supabase.co/functions/v1',
};
```

> **Security Note:** Never put your `service_role` key in `environment.ts` or anywhere in the frontend bundle. Only the publishable (`anon`) key belongs in the client. Also update `dataGroups[0].urls` in `ngsw-config.json` if you switch to a new Supabase project reference.

### 6. Run the App Locally

Start the Angular development server:

```bash
pnpm start
```

Open `http://localhost:4200` in your browser and sign in with the Owner account created in Step 3.

---

## Database Schema & Storage Buckets

### Tables (`supabase/schema.sql`)

| Table | Purpose | Key Columns | RLS Summary |
| :--- | :--- | :--- | :--- |
| `menu_items` | Food & drink catalog | `id`, `name`, `description`, `category`, `price`, `available`, `chef_name`, `image_url` | `anon` reads `available = true`; `authenticated` reads all; **Owner** writes |
| `orders` | Table orders & kitchen tickets | `id`, `table_number`, `customer_name`, `customer_phone`, `party_size`, `items` (`jsonb`), `status`, `eta_minutes`, `waiter_name`, `chef_name`, `notes` | `authenticated` reads & writes |
| `payments` | Whole & split order bills | `id`, `order_id`, `mode` (`whole` \| `equal` \| `per-contribution`), `total`, `parts` (`jsonb`) | `authenticated` reads & writes |
| `feedback` | Post-meal ratings & reviews | `id`, `order_id`, `food_rating` (1–5), `service_rating` (1–5), `chef_name`, `waiter_name`, `comment` | `authenticated` inserts; **Owner** reads, updates & deletes |
| `settings` | White-label brand configuration | `id` (`'default'`), `brand_name`, `logo_url`, `primary_color`, `accent_color`, `background_color` | `anon` & `authenticated` read; **Owner** writes |

### Storage Buckets

- **`branding`** *(public)*: Stores uploaded restaurant logos.
- **`menu-images`** *(public)*: Stores uploaded dish photos organized by category folder.
- **Validation & Policies**: `StorageService` enforces a **5 MB** maximum file size and allows `PNG`, `JPEG`, `WEBP`, `GIF`, and `SVG` images. Anyone can view public media URLs; only **Owners** can upload, update, or delete files.

---

## Edge Function API (`admin-users`)

Located at `supabase/functions/admin-users/index.ts`. Every request requires an `Authorization: Bearer <access_token>` header belonging to an **Owner** (requests from `waiter` or `chef` tokens return `403 Forbidden`).

| Method | Query / Path | Body | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin-users/users` (or `?id=<uuid>`) | — | Lists all staff members (`waiter` and `chef`), or fetches a single user when `id` is provided. |
| `POST` | `/admin-users/users/invite` | `{ name, email, role }` | Sends a Supabase email invite with `must_set_password: true` and redirects to `${APP_URL}/set-password`. |
| `PATCH` | `/admin-users/users/<id>` (or `?id=<uuid>`) | `{ id?, name?, role?, status?, on_leave? }` | Updates staff role (`waiter` \| `chef`), status (`hired` \| `suspended` \| `fired`), name, or leave flag. |
| `DELETE` | `/admin-users?id=<uuid>` | — | Soft-deletes a staff member by marking `status: 'fired'`, `on_leave: false`, and applying a long-term Auth ban (`876000h`). |

---

## Offline-First & PWA Capabilities

Kwa Mathe is built to stay usable during unstable restaurant Wi-Fi or temporary internet drops:

1. **Local Snapshot Cache (`km-cache-v1`)**: `DataService` caches menu items, orders, payments, and feedback in `localStorage` so the app boots and renders data even when offline.
2. **Offline Mutation Queue (`km-queue-v1`)**: Any create, update, or delete action performed while offline (or when a network request fails) is immediately applied optimistically to local UI state and queued. A badge in the top bar and sidebar displays the offline state and pending sync count.
3. **Automatic Re-Sync**: Listening to the browser `online` event, `DataService` automatically flushes queued mutations in order to Supabase and refreshes state once reconnected.
4. **Service Worker & Install Prompt**: In production builds, Angular's Service Worker (`ngsw-config.json`) prefetches the app shell, caches static assets, and applies a 1-hour freshness cache (with a 5-second network timeout) to Supabase API calls. Supported browsers show a custom install banner (with dedicated iOS Safari *Share → Add to Home Screen* instructions) that can be dismissed for 7 days.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `pnpm start` | Starts the Angular dev server at `http://localhost:4200` |
| `pnpm run build` | Builds the production bundle (with Service Worker) into `dist/kwa-mathe/browser` |
| `pnpm run preview` | Builds for production and serves locally via Cloudflare `wrangler dev` (ideal for testing PWA & offline behavior) |
| `pnpm run deploy` | Builds for production and deploys static assets to Cloudflare Workers via `wrangler deploy` |
| `pnpm run lint` | Runs ESLint across all TypeScript and HTML templates |
| `pnpm run lint:fix` | Runs ESLint with automatic fixes |
| `pnpm run format` | Checks code formatting with Prettier |
| `pnpm run format:write` | Formats source and config files with Prettier |
| `pnpm run fix:ci` | Runs `lint:fix` followed by `format:write` |

---

## Deployment & CI/CD

### Deploying to Cloudflare Workers

`wrangler.json` is pre-configured to serve the production Angular output (`dist/kwa-mathe/browser`) as Cloudflare Workers Static Assets under the worker name `kwa-mathe`:

```bash
# Authenticate once with Cloudflare
npx wrangler login

# Build and deploy
pnpm run deploy
```

### Continuous Integration

GitHub Actions (`.github/workflows/`) automatically runs formatting (`format`) and linting (`lint`) checks on every push to `main`.
