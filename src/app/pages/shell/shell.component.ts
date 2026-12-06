import { Component, computed, inject, signal } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

import {
  AuthService,
  DataService,
  NotifyService,
  ThemeService,
} from '../../services';

interface NavItem {
  label: string;
  path: string;
  icon: string;
  roles: ('owner' | 'waiter' | 'chef')[];
}

@Component({
  selector: 'mathe-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div
      class="min-h-screen bg-[hsl(var(--background))] pb-24 md:pb-0 md:pl-56"
    >
      <header
        class="sticky top-0 z-30 border-b bg-[hsl(var(--card)/0.94)] backdrop-blur"
      >
        <div
          class="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3"
        >
          <div class="flex min-w-0 items-center gap-3">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-sm font-bold"
              [style.background]="theme.current.primaryColor"
              style="color:#f6f3ea"
            >
              @if (theme.current.logoUrl) {
                <img
                  [src]="theme.current.logoUrl"
                  alt="logo"
                  class="h-full w-full object-cover"
                />
              } @else {
                <span>{{ initials() }}</span>
              }
            </div>
            <div class="min-w-0">
              <div
                class="truncate text-[15px] font-bold text-[hsl(var(--foreground))]"
                style="font-family:var(--font-display)"
              >
                {{ theme.current.brandName }}
              </div>
              <div
                class="truncate text-[11px] text-[hsl(var(--muted-foreground))]"
              >
                {{ auth.displayName() }} · {{ auth.role() }}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <button
              class="ui-btn-ghost relative"
              type="button"
              (click)="showNotices.set(!showNotices())"
              aria-label="Notifications"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
              >
                <path
                  d="M12 3a5 5 0 00-5 5v2.5l-1.5 2.5h13L17 10.5V8a5 5 0 00-5-5Z"
                />
                <path d="M9 17a3 3 0 006 0" />
              </svg>
              @if (notify.notices().length > 0) {
                <span
                  class="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[hsl(var(--accent))] px-1 text-[9px] font-bold text-[hsl(var(--accent-foreground))]"
                  >{{ notify.notices().length }}</span
                >
              }
            </button>
            <button
              class="ui-btn-secondary !px-3 !py-2 text-xs"
              type="button"
              (click)="logout()"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      @if (showNotices()) {
        <div class="mx-auto max-w-5xl px-4 pt-3">
          <div class="ui-card p-3">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-sm font-semibold">Notifications</span>
              <button
                class="text-xs text-[hsl(var(--muted-foreground))]"
                type="button"
                (click)="showNotices.set(false)"
              >
                Close
              </button>
            </div>
            @if (notify.notices().length === 0) {
              <p class="text-sm text-[hsl(var(--muted-foreground))]">
                You're all caught up.
              </p>
            } @else {
              <div class="flex flex-col gap-2">
                @for (n of notify.notices(); track n.id) {
                  <div
                    class="flex items-start justify-between gap-3 rounded-xl px-3 py-2 text-sm"
                    [class]="
                      n.type === 'success'
                        ? 'bg-[#eaf5ec] text-[#2f6a3a]'
                        : n.type === 'error'
                          ? 'bg-[#fdeceb] text-[#b33a2b]'
                          : 'bg-[hsl(var(--muted))] text-[hsl(var(--foreground))]'
                    "
                  >
                    <span>{{ n.message }}</span>
                    <button
                      class="shrink-0 text-xs opacity-70"
                      type="button"
                      (click)="notify.dismiss(n.id)"
                    >
                      Dismiss
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      }

      @if (data.pendingCount() > 0 || !data.online()) {
        <div class="mx-auto max-w-5xl px-4 pt-3">
          <div
            class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
          >
            @if (!data.online()) {
              <span>Offline mode. </span>
            }
            @if (data.pendingCount() > 0) {
              <span>{{ data.pendingCount() }} change(s) waiting to sync.</span>
            }
          </div>
        </div>
      }

      <main class="mx-auto max-w-5xl px-4 py-4">
        <router-outlet />
      </main>

      <nav
        class="fixed inset-x-0 bottom-0 z-30 border-t bg-[hsl(var(--card)/0.97)] backdrop-blur md:hidden"
        aria-label="Primary"
      >
        <div
          class="mx-auto grid max-w-5xl"
          [style.gridTemplateColumns]="
            'repeat(' + navItems().length + ', minmax(0,1fr))'
          "
        >
          @for (item of navItems(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="!text-[hsl(var(--primary))]"
              class="flex flex-col items-center gap-1 px-1 py-3 text-[10px] font-semibold text-[hsl(var(--muted-foreground))]"
            >
              <span class="h-5 w-5" [innerHTML]="item.icon"></span>
              <span class="max-w-full truncate">{{ item.label }}</span>
            </a>
          }
        </div>
      </nav>

      <nav
        class="fixed left-0 top-[65px] bottom-0 z-20 hidden w-56 border-r bg-[hsl(var(--card))] p-3 md:block"
        aria-label="Primary"
      >
        <div class="flex flex-col gap-1">
          @for (item of navItems(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="!bg-[hsl(var(--primary))] !text-[hsl(var(--primary-foreground))]"
              class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
            >
              <span class="h-5 w-5 shrink-0" [innerHTML]="item.icon"></span>
              <span>{{ item.label }}</span>
            </a>
          }
        </div>
      </nav>
    </div>
  `,
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  readonly notify = inject(NotifyService);
  readonly theme = inject(ThemeService);
  readonly data = inject(DataService);
  private readonly router = inject(Router);
  readonly showNotices = signal(false);

  private readonly allNav: NavItem[] = [
    {
      label: 'Home',
      path: '/home',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>',
      roles: ['owner', 'waiter', 'chef'],
    },
    {
      label: 'Dashboard',
      path: '/dashboard',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h16"/><path d="M7 16V9"/><path d="M12 20V4"/><path d="M17 20v-7"/></svg>',
      roles: ['owner'],
    },
    {
      label: 'Orders',
      path: '/orders',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 7h15l-1.5 9h-13z"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/><path d="M6 7 5 4H2"/></svg>',
      roles: ['owner', 'waiter'],
    },
    {
      label: 'Kitchen',
      path: '/kitchen',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h12v6a6 6 0 01-12 0V3Z"/><path d="M9 21h6"/><path d="M12 15v6"/></svg>',
      roles: ['owner', 'chef'],
    },
    {
      label: 'Menu',
      path: '/menu',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
      roles: ['owner', 'waiter', 'chef'],
    },
    {
      label: 'Pay',
      path: '/payments',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/></svg>',
      roles: ['owner', 'waiter'],
    },
    {
      label: 'Feedback',
      path: '/feedback',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l2.9 5.9 6.1.9-4.5 4.3 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.8l6.1-.9L12 3Z"/></svg>',
      roles: ['owner', 'waiter'],
    },
    {
      label: 'Settings',
      path: '/settings',
      icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7Z"/><path d="M19 12a7 7 0 00-.1-1l2.1-1.6-1.5-2.6-2.4 1a7 7 0 00-1.7-1l-.3-2.6h-3l-.3 2.6a7 7 0 00-1.7 1l-2.4-1-1.5 2.6L5.1 11a7 7 0 000 2l-2.1 1.6 1.5 2.6 2.4-1c.5.4 1.1.8 1.7 1l.3 2.6h3l.3-2.6c.6-.2 1.2-.6 1.7-1l2.4 1 1.5-2.6L18.9 13c.1-.3.1-.7.1-1Z"/></svg>',
      roles: ['owner'],
    },
  ];

  readonly navItems = computed(() =>
    this.allNav.filter((n) => n.roles.includes(this.auth.role()))
  );

  constructor() {
    void this.data.refreshAll();
  }

  initials(): string {
    const name = this.theme.current.brandName || 'KM';
    const parts = name.split(/\s+/).filter(Boolean);
    return (
      parts
        .slice(0, 2)
        .map((p) => p[0])
        .join('') || 'KM'
    ).toUpperCase();
  }

  async logout() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
