# KwaMathe

Restaurant operations PWA built with Angular 20, Supabase, and Tailwind CSS. It
covers menu and QR publishing, waiter orders, kitchen tickets, split payments
and receipts, feedback, staff administration, and owner analytics.

## Stack

- Angular 20 (standalone components, signals)
- Supabase (Postgres, Auth, Storage, Edge Functions)
- Tailwind CSS 3 + spartan/ui theme preset
- `@lucide/angular` icons, `ngx-echarts` charts
- Service worker for offline-first caching

## Requirements

- Bun (or npm)
- Supabase CLI (for schema and function deploys)

## Local development

```bash
bun install
bun start
```

Open `http://localhost:4200`.

## Environment

Supabase connection values live in `src/environments/environment.ts` and
`src/environments/environment.production.ts`:

```ts
export const environment = {
  production: false,
  supabaseUrl: 'https://<project-ref>.supabase.co',
  supabasePublishableKey: 'sb_publishable_...',
  functionsUrl: 'https://<project-ref>.supabase.co/functions/v1',
};
```

Only the publishable/anon key belongs in the browser bundle. The service-role
key is stored in Supabase Edge Function secrets.

## Database and storage

Apply the schema to a Supabase project:

```bash
supabase db query --remote=<project-ref> --yes -f supabase/schema.sql
```

This creates `menu_items`, `orders`, `payments`, `feedback`, `settings`, RLS
policies, and the public `branding` and `menu-images` storage buckets.

## Edge functions

`supabase/functions/admin-users` handles owner-only staff listing, invites,
role/status updates, and soft deletes. Deploy it with:

```bash
supabase functions deploy admin-users --project-ref <project-ref>
```

Set these function secrets:

```bash
supabase secrets set \
  APP_URL=https://your-app.example \
  ALLOWED_ORIGINS=https://your-app.example
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are provided
automatically by Supabase at runtime.

## Roles

- **Owner** — full access, staff management, settings, feedback, analytics.
- **Waiter** — orders, payments, menu/QR view.
- **Chef** — kitchen queue and menu view.

Owners are users without an `app_metadata.role`; staff receive `waiter` or
`chef` when invited.

## Scripts

```bash
bun start         # dev server
bun run build     # production build
bun run lint      # ESLint
bun run format    # Prettier check
bun run format:write
```

## PWA

The app registers a service worker (`ngsw-config.json`) and prompts users to
install it on supported browsers. The prompt can be dismissed for a week.
