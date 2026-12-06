import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { environment } from '../../../environments/environment';
import {
  AuthService,
  DataService,
  DEFAULT_BRAND,
  NotifyService,
  ThemeService,
} from '../../services';

interface ManagedUser {
  id: string;
  email: string;
  name: string;
  role: 'waiter' | 'chef' | null;
  status: 'hired' | 'suspended' | 'fired';
  on_leave: boolean;
  created_at: string | null;
  last_sign_in_at: string | null;
}

@Component({
  selector: 'mathe-settings',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]"
        >
          Owner
        </p>
        <h1
          class="mt-1 text-2xl font-bold"
          style="font-family:var(--font-display)"
        >
          Settings
        </h1>
        <p class="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Configure your brand, team, and connections.
        </p>
      </div>

      <div class="flex gap-2 overflow-x-auto pb-1">
        @for (t of tabs; track t) {
          <button
            type="button"
            (click)="tab = t"
            class="shrink-0 rounded-full border px-3 py-2 text-xs font-semibold"
            [class]="
              tab === t
                ? 'border-transparent bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                : 'bg-white text-[hsl(var(--muted-foreground))]'
            "
          >
            {{ t }}
          </button>
        }
      </div>

      @if (tab === 'Team') {
        <div class="ui-card p-4 space-y-4">
          <div class="text-sm font-semibold">Invite staff member</div>
          <div class="grid grid-cols-1 gap-3">
            <div>
              <label class="ui-label" for="st-name">Full name</label>
              <input
                id="st-name"
                class="ui-input"
                [(ngModel)]="inviteName"
                placeholder="e.g. Jane Wanjiku"
              />
            </div>
            <div>
              <label class="ui-label" for="st-email">Email</label>
              <input
                id="st-email"
                class="ui-input"
                type="email"
                [(ngModel)]="inviteEmail"
                placeholder="name@example.com"
              />
            </div>
            <div>
              <label class="ui-label" for="st-role">Role</label>
              <select id="st-role" class="ui-input" [(ngModel)]="inviteRole">
                <option value="waiter">Waiter</option>
                <option value="chef">Chef</option>
              </select>
            </div>
          </div>
          <p class="text-xs text-[hsl(var(--muted-foreground))]">
            An email invite will be sent. The user will set their password on
            first login.
          </p>
          @if (teamError()) {
            <div
              class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {{ teamError() }}
            </div>
          }
          <button
            class="ui-btn w-full"
            type="button"
            (click)="invite()"
            [disabled]="teamLoading()"
          >
            {{ teamLoading() ? 'Sending invite…' : 'Send invite' }}
          </button>
        </div>

        <div class="ui-card p-4">
          <div class="mb-3 flex items-center justify-between">
            <div class="text-sm font-semibold">Team members</div>
            <button
              class="ui-btn-secondary !px-3 !py-2 text-xs"
              type="button"
              (click)="loadUsers()"
            >
              Refresh
            </button>
          </div>
          @if (users().length === 0) {
            <p class="text-sm text-[hsl(var(--muted-foreground))]">
              No staff users yet.
            </p>
          } @else {
            <div class="space-y-3">
              @for (u of users(); track u.id) {
                <div class="rounded-2xl border p-3">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <div class="truncate text-sm font-semibold">
                        {{ u.name || 'Unnamed' }}
                      </div>
                      <div
                        class="truncate text-xs text-[hsl(var(--muted-foreground))]"
                      >
                        {{ u.email }}
                      </div>
                    </div>
                    <span class="ui-badge" [class]="u.status">{{
                      u.status
                    }}</span>
                  </div>
                  <div class="mt-3 grid grid-cols-2 gap-2">
                    <div>
                      <label class="ui-label" [attr.for]="'role-' + u.id"
                        >Role</label
                      >
                      <select
                        class="ui-input !py-2"
                        [attr.id]="'role-' + u.id"
                        [ngModel]="u.role"
                        (ngModelChange)="updateUser(u, { role: $event })"
                      >
                        <option value="waiter">Waiter</option>
                        <option value="chef">Chef</option>
                      </select>
                    </div>
                    <div>
                      <label class="ui-label" [attr.for]="'status-' + u.id"
                        >Status</label
                      >
                      <select
                        class="ui-input !py-2"
                        [attr.id]="'status-' + u.id"
                        [ngModel]="u.status"
                        (ngModelChange)="updateUser(u, { status: $event })"
                      >
                        <option value="hired">Hired</option>
                        <option value="suspended">Suspended</option>
                        <option value="fired">Fired</option>
                      </select>
                    </div>
                  </div>
                  <div class="mt-3 flex items-center justify-between gap-3">
                    <label class="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        [ngModel]="u.on_leave"
                        (ngModelChange)="updateUser(u, { on_leave: $event })"
                      />
                      <span>On leave</span>
                    </label>
                    <button
                      class="text-xs font-semibold text-red-600"
                      type="button"
                      (click)="fireUser(u)"
                    >
                      Mark fired
                    </button>
                  </div>
                </div>
              }
            </div>
          }
          <p class="mt-3 text-[11px] text-[hsl(var(--muted-foreground))]">
            "Delete" marks a user as fired (soft delete).
          </p>
        </div>
      }

      @if (tab === 'Brand') {
        <div class="ui-card p-4 space-y-4">
          <div class="text-sm font-semibold">Appearance / White label</div>
          <div>
            <label class="ui-label" for="br-name">Brand name</label>
            <input
              id="br-name"
              class="ui-input"
              [(ngModel)]="brand.brandName"
            />
          </div>
          <div>
            <label class="ui-label" for="br-logo">Logo URL (optional)</label>
            <input
              id="br-logo"
              class="ui-input"
              [(ngModel)]="brand.logoUrl"
              placeholder="https://..."
            />
          </div>
          <div class="grid grid-cols-1 gap-3">
            <div>
              <label class="ui-label" for="br-primary">Primary color</label>
              <div class="flex gap-2">
                <input
                  id="br-primary"
                  class="ui-input"
                  [(ngModel)]="brand.primaryColor"
                />
                <input
                  type="color"
                  [(ngModel)]="brand.primaryColor"
                  class="h-11 w-14 rounded-xl border bg-white p-1"
                  aria-label="Primary color picker"
                />
              </div>
            </div>
            <div>
              <label class="ui-label" for="br-accent">Accent color</label>
              <div class="flex gap-2">
                <input
                  id="br-accent"
                  class="ui-input"
                  [(ngModel)]="brand.accentColor"
                />
                <input
                  type="color"
                  [(ngModel)]="brand.accentColor"
                  class="h-11 w-14 rounded-xl border bg-white p-1"
                  aria-label="Accent color picker"
                />
              </div>
            </div>
            <div>
              <label class="ui-label" for="br-bg">Background color</label>
              <div class="flex gap-2">
                <input
                  id="br-bg"
                  class="ui-input"
                  [(ngModel)]="brand.backgroundColor"
                />
                <input
                  type="color"
                  [(ngModel)]="brand.backgroundColor"
                  class="h-11 w-14 rounded-xl border bg-white p-1"
                  aria-label="Background color picker"
                />
              </div>
            </div>
          </div>
          <div class="flex gap-2">
            <button class="ui-btn flex-1" type="button" (click)="saveBrand()">
              Save brand
            </button>
            <button
              class="ui-btn-secondary"
              type="button"
              (click)="resetBrand()"
            >
              Reset default
            </button>
          </div>
        </div>

        <div class="ui-card p-4">
          <div class="mb-2 text-sm font-semibold">Preview</div>
          <div
            class="rounded-2xl p-4"
            [style.background]="brand.backgroundColor"
          >
            <div
              class="rounded-2xl p-4 text-white"
              [style.background]="brand.primaryColor"
            >
              <div class="text-xs opacity-80">{{ brand.brandName }}</div>
              <div
                class="mt-1 text-lg font-bold"
                style="font-family:var(--font-display)"
              >
                Service that feels like home
              </div>
              <button
                class="mt-3 rounded-xl px-3 py-2 text-sm font-semibold"
                [style.background]="brand.accentColor"
                [style.color]="'#18321f'"
              >
                Sample action
              </button>
            </div>
          </div>
        </div>
      }

      @if (tab === 'Connections') {
        <div class="ui-card p-4 space-y-4">
          <div class="text-sm font-semibold">Supabase configuration</div>
          <p class="text-sm text-[hsl(var(--muted-foreground))]">
            The app uses Supabase for database, storage, and auth. These values
            are configured in the app environment.
          </p>
          <div>
            <label class="ui-label" for="sb-url">Project URL</label>
            <input
              id="sb-url"
              class="ui-input"
              [value]="env.supabaseUrl"
              readonly
            />
          </div>
          <div>
            <label class="ui-label" for="sb-key">Publishable key</label>
            <input
              id="sb-key"
              class="ui-input"
              [value]="env.supabasePublishableKey"
              readonly
            />
          </div>
          <div>
            <label class="ui-label" for="api-url">User management API</label>
            <input
              id="api-url"
              class="ui-input"
              [value]="env.apiBaseUrl"
              readonly
            />
          </div>
          <div
            class="rounded-xl bg-[hsl(var(--muted))] p-3 text-xs text-[hsl(var(--muted-foreground))]"
          >
            The secret/service key is kept server-side in the FastAPI backend
            (<code>api/.env</code>) and is never exposed to the browser.
          </div>
        </div>

        <div class="ui-card p-4 space-y-3">
          <div class="text-sm font-semibold">System</div>
          <div class="flex items-center justify-between gap-3 text-sm">
            <span class="text-[hsl(var(--muted-foreground))]"
              >Offline support</span
            >
            <span class="ui-badge completed">PWA enabled</span>
          </div>
          <div class="flex items-center justify-between gap-3 text-sm">
            <span class="text-[hsl(var(--muted-foreground))]"
              >Pending sync items</span
            >
            <span class="font-semibold">{{ data.pendingCount() }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 text-sm">
            <span class="text-[hsl(var(--muted-foreground))]">Connection</span>
            <span
              class="ui-badge"
              [class]="data.online() ? 'completed' : 'pending'"
              >{{ data.online() ? 'online' : 'offline' }}</span
            >
          </div>
        </div>
      }
    </div>
  `,
})
export class SettingsComponent {
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotifyService);
  readonly theme = inject(ThemeService);
  readonly data = inject(DataService);
  readonly env = environment;

  readonly tabs = ['Team', 'Brand', 'Connections'] as const;
  tab: (typeof this.tabs)[number] = 'Team';

  inviteName = '';
  inviteEmail = '';
  inviteRole: 'waiter' | 'chef' = 'waiter';
  readonly teamLoading = signal(false);
  readonly teamError = signal('');
  readonly users = signal<ManagedUser[]>([]);

  brand = { ...this.theme.current };

  constructor() {
    void this.loadUsers();
  }

  async loadUsers() {
    this.teamError.set('');
    try {
      const res = await this.auth.apiFetch<{ users: ManagedUser[] }>('/users');
      this.users.set(res.users || []);
    } catch (e: unknown) {
      // API may not be running; show message but don't break page
      this.teamError.set(
        e instanceof Error
          ? e.message
          : 'Could not load users. Is the admin API running?'
      );
    }
  }

  async invite() {
    this.teamError.set('');
    if (!this.inviteName.trim() || !this.inviteEmail.trim()) {
      this.teamError.set('Name and email are required.');
      return;
    }
    this.teamLoading.set(true);
    try {
      await this.auth.apiFetch('/users/invite', {
        method: 'POST',
        body: JSON.stringify({
          name: this.inviteName.trim(),
          email: this.inviteEmail.trim(),
          role: this.inviteRole,
        }),
      });
      this.notify.success('Invite sent.');
      this.inviteName = '';
      this.inviteEmail = '';
      await this.loadUsers();
    } catch (e: unknown) {
      this.teamError.set(
        e instanceof Error ? e.message : 'Could not invite user.'
      );
    } finally {
      this.teamLoading.set(false);
    }
  }

  async updateUser(
    u: ManagedUser,
    patch: Partial<Pick<ManagedUser, 'role' | 'status' | 'on_leave'>>
  ) {
    try {
      await this.auth.apiFetch(`/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      this.notify.success('User updated.');
      await this.loadUsers();
    } catch (e: unknown) {
      this.notify.error(e instanceof Error ? e.message : 'Update failed.');
    }
  }

  async fireUser(u: ManagedUser) {
    if (!confirm(`Mark ${u.name || u.email} as fired?`)) return;
    try {
      await this.auth.apiFetch(`/users/${u.id}`, { method: 'DELETE' });
      this.notify.success('User marked as fired.');
      await this.loadUsers();
    } catch (e: unknown) {
      this.notify.error(e instanceof Error ? e.message : 'Action failed.');
    }
  }

  saveBrand() {
    this.theme.save({ ...this.brand });
    this.notify.success('Brand settings saved.');
  }

  resetBrand() {
    this.brand = { ...DEFAULT_BRAND };
    this.theme.reset();
    this.notify.info('Default theme restored.');
  }
}
