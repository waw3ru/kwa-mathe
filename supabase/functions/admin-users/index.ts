import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const APP_URL = Deno.env.get('APP_URL') ?? '';
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '*')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

type Role = 'waiter' | 'chef';
type Status = 'hired' | 'suspended' | 'fired';

interface InviteBody {
  email?: string;
  name?: string;
  role?: Role;
}

interface UpdateBody {
  id?: string;
  name?: string;
  role?: Role;
  status?: Status;
  on_leave?: boolean;
}

function resolveOrigin(request: Request): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  if (ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin)) {
    return origin;
  }
  return null;
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = resolveOrigin(request);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(
  request: Request,
  body: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(request),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function extractUserId(url: URL, bodyId?: string): string | null {
  const fromQuery = url.searchParams.get('id')?.trim();
  if (fromQuery) return fromQuery;
  const match = url.pathname.match(/\/users\/([^/]+)\/?$/);
  if (match && match[1] && match[1] !== 'invite') {
    return decodeURIComponent(match[1]);
  }
  const fromBody = bodyId?.trim();
  return fromBody || null;
}

function serializeUser(user: {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
  created_at?: string | null;
  last_sign_in_at?: string | null;
  invited_at?: string | null;
}) {
  const appMeta = user.app_metadata ?? {};
  const userMeta = user.user_metadata ?? {};
  return {
    id: user.id,
    email: user.email ?? '',
    name:
      (userMeta['name'] as string) ||
      (userMeta['full_name'] as string) ||
      '',
    role:
      (appMeta['role'] as string) ??
      (userMeta['role'] as string) ??
      null,
    status: (userMeta['status'] as string) ?? 'hired',
    on_leave: Boolean(userMeta['on_leave'] ?? false),
    created_at: user.created_at ?? null,
    last_sign_in_at: user.last_sign_in_at ?? null,
    invited_at: user.invited_at ?? null,
  };
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !ANON_KEY) {
    return json(request, { message: 'Server is not configured.' }, 500);
  }

  const token = bearerToken(request);
  if (!token) {
    return json(request, { message: 'Missing bearer token.' }, 401);
  }

  const authClient = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return json(request, { message: 'Invalid session.' }, 401);
  }

  const role = user.app_metadata?.['role'];
  if (role === 'waiter' || role === 'chef') {
    return json(request, { message: 'Owner access required.' }, 403);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const url = new URL(request.url);
  const method = request.method;

  try {
    if (method === 'GET') {
      const idFromRequest = extractUserId(url);
      if (idFromRequest) {
        const { data, error } = await admin.auth.admin.getUserById(idFromRequest);
        if (error || !data?.user) {
          return json(request, { message: 'User not found.' }, 404);
        }
        return json(request, { user: serializeUser(data.user) });
      }

      const users = [];
      let page = 1;
      const perPage = 200;
      for (;;) {
        const { data, error } = await admin.auth.admin.listUsers({
          page,
          perPage,
        });
        if (error) throw error;
        const batch = data?.users ?? [];
        users.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
      }

      const staff = users
        .filter((entry) => entry.id !== user.id)
        .map(serializeUser)
        .sort((a, b) =>
          (a.name || a.email).localeCompare(b.name || b.email)
        );

      return json(request, { users: staff });
    }

    if (method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as InviteBody;
      const name = (body.name ?? '').trim();
      const email = (body.email ?? '').trim();
      const inviteRole = body.role;

      if (!name) return json(request, { message: 'Name is required.' }, 400);
      if (!email) return json(request, { message: 'Email is required.' }, 400);
      if (inviteRole !== 'waiter' && inviteRole !== 'chef') {
        return json(request, { message: 'Role must be waiter or chef.' }, 400);
      }

      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        data: {
          name,
          full_name: name,
          role: inviteRole,
          status: 'hired',
          on_leave: false,
          must_set_password: true,
        },
        ...(APP_URL ? { redirectTo: `${APP_URL.replace(/\/$/, '')}/set-password` } : {}),
      });

      if (error) {
        return json(request, { message: error.message }, 400);
      }

      let invited = data?.user ?? null;
      if (invited) {
        const { data: updated, error: roleError } =
          await admin.auth.admin.updateUserById(invited.id, {
            app_metadata: {
              ...(invited.app_metadata ?? {}),
              role: inviteRole,
            },
          });
        if (!roleError && updated?.user) {
          invited = updated.user;
        }
      }

      return json(
        request,
        { user: invited ? serializeUser(invited) : null },
        201
      );
    }

    if (method === 'PATCH') {
      const body = (await request.json().catch(() => ({}))) as UpdateBody;
      const userId = extractUserId(url, body.id) ?? '';
      if (!userId) return json(request, { message: 'User id required.' }, 400);

      const { data: existing, error: getError } =
        await admin.auth.admin.getUserById(userId);
      if (getError || !existing?.user) {
        return json(request, { message: 'User not found.' }, 404);
      }

      const appMeta = { ...(existing.user.app_metadata ?? {}) };
      const userMeta = { ...(existing.user.user_metadata ?? {}) };

      if (body.role !== undefined) {
        if (body.role !== 'waiter' && body.role !== 'chef') {
          return json(request, { message: 'Invalid role.' }, 400);
        }
        appMeta['role'] = body.role;
      }

      if (body.name !== undefined) {
        const name = body.name.trim();
        if (!name) {
          return json(request, { message: 'Name cannot be empty.' }, 400);
        }
        userMeta['name'] = name;
        userMeta['full_name'] = name;
      }

      if (body.status !== undefined) {
        if (!['hired', 'suspended', 'fired'].includes(body.status)) {
          return json(request, { message: 'Invalid status.' }, 400);
        }
        userMeta['status'] = body.status;
      }

      if (body.on_leave !== undefined) {
        userMeta['on_leave'] = Boolean(body.on_leave);
      }

      const { data, error } = await admin.auth.admin.updateUserById(userId, {
        app_metadata: appMeta,
        user_metadata: userMeta,
      });

      if (error) return json(request, { message: error.message }, 400);
      return json(request, {
        user: data?.user ? serializeUser(data.user) : null,
      });
    }

    if (method === 'DELETE') {
      const userId = extractUserId(url) ?? '';
      if (!userId) return json(request, { message: 'User id required.' }, 400);

      const { data: existing, error: getError } =
        await admin.auth.admin.getUserById(userId);
      if (getError || !existing?.user) {
        return json(request, { message: 'User not found.' }, 404);
      }

      const userMeta = { ...(existing.user.user_metadata ?? {}) };
      userMeta['status'] = 'fired';
      userMeta['on_leave'] = false;

      const { data, error } = await admin.auth.admin.updateUserById(userId, {
        user_metadata: userMeta,
        ban_duration: '876000h',
      });

      if (error) return json(request, { message: error.message }, 400);
      return json(request, {
        user: data?.user ? serializeUser(data.user) : null,
      });
    }

    return json(request, { message: 'Method not allowed.' }, 405);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unexpected server error.';
    return json(request, { message }, 500);
  }
});
