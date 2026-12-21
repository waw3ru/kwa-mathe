import type { OnDestroy } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { environment } from '../../../environments/environment';
import {
  AuthService,
  DataService,
  DEFAULT_BRAND,
  isSafeImageUrl,
  NotifyService,
  StorageService,
  ThemeService,
} from '../../services';
import { PaginationComponent } from '../../ui/pagination.component';
import { SearchSelectComponent } from '../../ui/search-select.component';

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
  imports: [FormsModule, PaginationComponent, SearchSelectComponent],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
        >
          Owner
        </p>
        <h1 class="ui-page-title mt-1 text-2xl font-bold">Settings</h1>
        <p class="ui-page-subtitle mt-1 text-sm">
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
                : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))]'
            "
          >
            {{ t }}
          </button>
        }
      </div>

      @if (tab === 'Team') {
        <div class="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
          <div class="ui-card space-y-3 p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h2 class="ui-section-title text-sm font-semibold">
                  Team members
                </h2>
                <span class="ui-badge">{{ users().length }}</span>
              </div>
              <button
                class="ui-btn-secondary !px-3 !py-2 text-xs"
                type="button"
                (click)="loadUsers()"
                [disabled]="usersLoading()"
              >
                {{ usersLoading() ? 'Loading…' : 'Refresh' }}
              </button>
            </div>

            <div>
              <label class="sr-only" for="st-user-search">
                Search team members
              </label>
              <input
                id="st-user-search"
                type="search"
                class="ui-input"
                [ngModel]="userSearch()"
                (ngModelChange)="userSearch.set($event); userPage.set(1)"
                placeholder="Search by name, email, role, or status…"
              />
            </div>

            @if (usersError()) {
              <div
                role="alert"
                class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                <span class="min-w-0 flex-1">{{ usersError() }}</span>
                <button
                  type="button"
                  class="shrink-0 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                  (click)="loadUsers()"
                >
                  Retry
                </button>
              </div>
            }

            @if (usersLoading() && users().length === 0) {
              <p class="py-4 text-sm text-[hsl(var(--muted-foreground))]">
                Loading team members…
              </p>
            } @else if (filteredUsers().length === 0 && !usersError()) {
              <p class="py-4 text-sm text-[hsl(var(--muted-foreground))]">
                @if (userSearch().trim()) {
                  No team members match "{{ userSearch().trim() }}".
                } @else {
                  No staff users yet.
                }
              </p>
            } @else if (filteredUsers().length > 0) {
              <div class="space-y-3">
                @for (u of pagedUsers(); track u.id) {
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
                        <mathe-search-select
                          [inputId]="'role-' + u.id"
                          [options]="roleOptions"
                          [ngModel]="u.role ?? 'waiter'"
                          (ngModelChange)="updateUser(u, { role: $event })"
                          placeholder="Role"
                        />
                      </div>
                      <div>
                        <label class="ui-label" [attr.for]="'status-' + u.id"
                          >Status</label
                        >
                        <mathe-search-select
                          [inputId]="'status-' + u.id"
                          [options]="statusOptions"
                          [ngModel]="u.status"
                          (ngModelChange)="updateUser(u, { status: $event })"
                          placeholder="Status"
                        />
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
              <mathe-pagination
                [page]="userPage()"
                [total]="filteredUsers().length"
                [pageSize]="userPageSize"
                (pageChange)="userPage.set($event)"
              />
            }
            <p class="text-[11px] text-[hsl(var(--muted-foreground))]">
              "Mark fired" soft-deletes a user and revokes access.
            </p>
          </div>

          <div class="ui-card space-y-4 p-4">
            <h2 class="ui-section-title text-sm font-semibold">
              Invite staff member
            </h2>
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
                <mathe-search-select
                  inputId="st-role"
                  [options]="roleOptions"
                  [ngModel]="inviteRole"
                  (ngModelChange)="setInviteRole($event)"
                  placeholder="Choose a role"
                />
              </div>
            </div>
            <p class="text-xs text-[hsl(var(--muted-foreground))]">
              An email invite will be sent. The user will set their password on
              first login.
            </p>
            @if (teamError()) {
              <div
                role="alert"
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
            <label class="ui-label" for="br-logo">Logo</label>
            <div class="flex items-center gap-3">
              <div
                class="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-[hsl(var(--muted))]"
              >
                @if (brand.logoUrl) {
                  <img
                    [src]="brand.logoUrl"
                    alt="Brand logo preview"
                    class="h-full w-full object-cover"
                  />
                } @else {
                  <span class="text-xs font-bold">{{ logoInitials() }}</span>
                }
              </div>
              <div class="flex-1">
                <input
                  id="br-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  class="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[hsl(var(--primary))] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[hsl(var(--primary-foreground))]"
                  (change)="uploadLogo($event)"
                />
                <p class="mt-1 text-[11px] text-[hsl(var(--muted-foreground))]">
                  PNG, JPG, WEBP, GIF or SVG up to 5 MB.
                </p>
              </div>
            </div>
            @if (uploadingLogo()) {
              <p class="mt-2 text-xs text-[hsl(var(--muted-foreground))]">
                Uploading logo…
              </p>
            }
            <input
              class="ui-input mt-2"
              [ngModel]="brand.logoUrl"
              (ngModelChange)="brand.logoUrl = $event"
              placeholder="Or paste an image URL (https://...)"
              aria-label="Logo URL"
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
            <label class="ui-label" for="api-url"
              >User management function</label
            >
            <input
              id="api-url"
              class="ui-input"
              [value]="env.functionsUrl + '/admin-users'"
              readonly
            />
          </div>
          <div
            class="rounded-xl bg-[hsl(var(--muted))] p-3 text-xs text-[hsl(var(--muted-foreground))]"
          >
            The service-role key stays server-side in Supabase Edge Function
            secrets and is never exposed to the browser.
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
            <span class="font-semibold">{{ pendingCount() }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 text-sm">
            <span class="text-[hsl(var(--muted-foreground))]">Connection</span>
            <span
              class="ui-badge"
              [class]="online() ? 'completed' : 'pending'"
              >{{ online() ? 'online' : 'offline' }}</span
            >
          </div>
        </div>
      }
    </div>
  `,
})
export class SettingsComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotifyService);
  private readonly storage = inject(StorageService);
  readonly theme = inject(ThemeService);
  readonly data = inject(DataService);
  readonly online = toSignal(this.data.online$, {
    initialValue: this.data.online,
  });
  readonly pendingCount = toSignal(this.data.pendingCount$, {
    initialValue: this.data.pendingCount,
  });
  readonly env = environment;

  readonly roleOptions = [
    { value: 'waiter', label: 'Waiter' },
    { value: 'chef', label: 'Chef' },
  ];
  readonly statusOptions = [
    { value: 'hired', label: 'Hired' },
    { value: 'suspended', label: 'Suspended' },
    { value: 'fired', label: 'Fired' },
  ];

  readonly tabs = ['Team', 'Brand', 'Connections'] as const;
  tab: (typeof this.tabs)[number] = 'Team';

  inviteName = '';
  inviteEmail = '';
  inviteRole: 'waiter' | 'chef' = 'waiter';
  readonly teamLoading = signal(false);
  readonly teamError = signal('');
  readonly usersLoading = signal(false);
  readonly usersError = signal('');
  readonly userSearch = signal('');
  readonly users = signal<ManagedUser[]>([]);
  readonly uploadingLogo = signal(false);
  readonly userPage = signal(1);
  readonly userPageSize = 6;
  readonly filteredUsers = computed(() => {
    const q = this.userSearch().trim().toLowerCase();
    if (!q) return this.users();
    return this.users().filter((u) => {
      const haystack =
        `${u.name} ${u.email} ${u.role ?? ''} ${u.status}`.toLowerCase();
      return haystack.includes(q);
    });
  });
  readonly pagedUsers = computed(() => {
    const start = (this.userPage() - 1) * this.userPageSize;
    return this.filteredUsers().slice(start, start + this.userPageSize);
  });

  brand = { ...this.theme.current };

  constructor() {
    void this.loadUsers();
  }

  ngOnDestroy() {
    this.auth.ngOnDestroy();
    this.data.ngOnDestroy();
  }

  async loadUsers() {
    this.usersError.set('');
    this.usersLoading.set(true);
    try {
      const res = await this.auth.apiFetch<
        { users?: ManagedUser[]; data?: ManagedUser[] } | ManagedUser[]
      >('/users');
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.users)
          ? res.users
          : Array.isArray(res?.data)
            ? res.data
            : [];
      this.users.set(list);
      this.userPage.set(1);
    } catch (e: unknown) {
      this.usersError.set(
        e instanceof Error
          ? e.message
          : 'Could not load users. Check the admin-users function.'
      );
    } finally {
      this.usersLoading.set(false);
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

  setInviteRole(value: string) {
    if (value === 'waiter' || value === 'chef') this.inviteRole = value;
  }

  async uploadLogo(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingLogo.set(true);
    try {
      this.brand.logoUrl = await this.storage.upload('branding', file, 'logo');
      this.notify.success('Logo uploaded. Save brand to apply it.');
    } catch (e: unknown) {
      this.notify.error(e instanceof Error ? e.message : 'Logo upload failed.');
    } finally {
      this.uploadingLogo.set(false);
      input.value = '';
    }
  }

  logoInitials(): string {
    return (
      (this.brand.brandName || 'KM')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('') || 'KM'
    ).toUpperCase();
  }

  async saveBrand() {
    if (this.brand.logoUrl && !isSafeImageUrl(this.brand.logoUrl)) {
      this.notify.error('Logo must be an http(s) image URL or an upload.');
      return;
    }
    await this.theme.save({ ...this.brand });
    this.notify.success('Brand settings saved.');
  }

  async resetBrand() {
    this.brand = { ...DEFAULT_BRAND };
    await this.theme.reset();
    this.notify.info('Default theme restored.');
  }
}
