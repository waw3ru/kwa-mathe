import { Component, computed, inject, signal } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import type { LucideIcon } from '@lucide/angular';
import {
  LucideAlertCircle,
  LucideBell,
  LucideCheckCircle2,
  LucideChefHat,
  LucideCreditCard,
  LucideDynamicIcon,
  LucideHouse,
  LucideInfo,
  LucideLayoutDashboard,
  LucideLogOut,
  LucideSettings,
  LucideShoppingCart,
  LucideStar,
  LucideUtensilsCrossed,
  LucideX,
} from '@lucide/angular';

import {
  AuthService,
  DataService,
  NotifyService,
  ThemeService,
} from '../../services';
import { ThemeToggleComponent } from '../../ui/theme-toggle.component';

interface NavItem {
  label: string;
  shortLabel: string;
  path: string;
  icon: LucideIcon;
  roles: ('owner' | 'waiter' | 'chef')[];
}

@Component({
  selector: 'mathe-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ThemeToggleComponent,
    LucideAlertCircle,
    LucideBell,
    LucideCheckCircle2,
    LucideDynamicIcon,
    LucideInfo,
    LucideLogOut,
    LucideX,
  ],
  template: `
    <div class="min-h-screen bg-[hsl(var(--background))]">
      <header
        class="sticky top-0 z-30 w-full border-b bg-[hsl(var(--card)/0.92)] backdrop-blur"
      >
        <div
          class="flex h-14 w-full items-center justify-between gap-3 px-3 sm:px-5"
        >
          <div class="flex min-w-0 items-center gap-3">
            <a
              routerLink="/home"
              class="flex min-w-0 items-center gap-3"
              aria-label="Go to home"
            >
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xs font-bold"
                [style.background]="theme.current.primaryColor"
                style="color:#f6f3ea"
              >
                @if (theme.current.logoUrl) {
                  <img
                    [src]="theme.current.logoUrl"
                    alt=""
                    class="h-full w-full object-cover"
                  />
                } @else {
                  <span>{{ initials() }}</span>
                }
              </span>
              <span class="min-w-0">
                <span
                  class="block truncate text-sm font-bold text-[hsl(var(--foreground))]"
                  style="font-family:var(--font-display)"
                >
                  {{ theme.current.brandName }}
                </span>
                <span
                  class="block truncate text-[11px] text-[hsl(var(--muted-foreground))]"
                >
                  {{ auth.displayName() }} · {{ auth.role() }}
                </span>
              </span>
            </a>
          </div>

          <div class="flex items-center gap-1">
            @if (!data.online() || data.pendingCount() > 0) {
              <span
                class="hidden items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 sm:flex dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                [title]="
                  data.online()
                    ? data.pendingCount() + ' change(s) waiting to sync'
                    : 'You are offline'
                "
              >
                <span
                  class="h-1.5 w-1.5 rounded-full bg-amber-500"
                  aria-hidden="true"
                ></span>
                {{
                  data.online() ? data.pendingCount() + ' pending' : 'Offline'
                }}
              </span>
            }

            <mathe-theme-toggle />

            <div class="relative">
              <button
                class="ui-btn-ghost relative !px-2.5 !py-2"
                type="button"
                (click)="toggleNotices()"
                aria-label="Notifications"
                [attr.aria-expanded]="showNotices()"
              >
                <svg lucideBell class="h-5 w-5"></svg>
                @if (notify.notices().length > 0) {
                  <span
                    class="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[hsl(var(--accent))] px-1 text-[9px] font-bold text-[hsl(var(--accent-foreground))]"
                    >{{ notify.notices().length }}</span
                  >
                }
              </button>

              @if (showNotices()) {
                <div
                  class="fixed inset-0 z-40"
                  (click)="showNotices.set(false)"
                  aria-hidden="true"
                ></div>
                <div
                  class="hlm-dropdown absolute right-0 top-full z-50 mt-2 w-[min(21rem,calc(100vw-1.5rem))]"
                  role="dialog"
                  aria-label="Notifications"
                >
                  <div
                    class="flex items-center justify-between border-b px-4 py-3"
                  >
                    <div>
                      <div class="text-sm font-semibold">Notifications</div>
                      <div
                        class="text-[11px] text-[hsl(var(--muted-foreground))]"
                      >
                        {{ notify.notices().length }} update(s)
                      </div>
                    </div>
                    <div class="flex items-center gap-1">
                      @if (notify.notices().length > 0) {
                        <button
                          type="button"
                          class="ui-btn-ghost !px-2 !py-1 text-[11px]"
                          (click)="notify.clear()"
                        >
                          Clear all
                        </button>
                      }
                      <button
                        type="button"
                        class="ui-btn-ghost !p-1.5"
                        aria-label="Close notifications"
                        (click)="showNotices.set(false)"
                      >
                        <svg lucideX class="h-4 w-4"></svg>
                      </button>
                    </div>
                  </div>

                  <div class="max-h-80 overflow-y-auto p-1">
                    @if (notify.notices().length === 0) {
                      <div class="flex flex-col items-center gap-2 px-4 py-8">
                        <svg
                          lucideBell
                          class="h-7 w-7 text-[hsl(var(--muted-foreground))]"
                        ></svg>
                        <p class="text-xs text-[hsl(var(--muted-foreground))]">
                          You're all caught up.
                        </p>
                      </div>
                    } @else {
                      @for (n of notify.notices(); track n.id) {
                        <div
                          class="flex items-start gap-2.5 rounded-lg px-3 py-2.5 transition-colors hover:bg-[hsl(var(--muted))]"
                        >
                          @switch (n.type) {
                            @case ('success') {
                              <svg
                                lucideCheckCircle2
                                class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                              ></svg>
                            }
                            @case ('error') {
                              <svg
                                lucideAlertCircle
                                class="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                              ></svg>
                            }
                            @default {
                              <svg
                                lucideInfo
                                class="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                              ></svg>
                            }
                          }
                          <span class="flex-1 text-xs leading-5">{{
                            n.message
                          }}</span>
                          <button
                            type="button"
                            class="ui-btn-ghost shrink-0 !p-1"
                            aria-label="Dismiss notification"
                            (click)="notify.dismiss(n.id)"
                          >
                            <svg lucideX class="h-3.5 w-3.5"></svg>
                          </button>
                        </div>
                      }
                    }
                  </div>
                </div>
              }
            </div>

            <button
              class="ui-btn-secondary !px-3 !py-2 text-xs"
              type="button"
              (click)="logout()"
            >
              <svg lucideLogOut class="h-4 w-4"></svg>
              <span class="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
      </header>

      <div class="flex">
        <aside
          class="fixed left-0 top-14 bottom-0 z-20 hidden w-60 border-r border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar))] p-3 text-[hsl(var(--sidebar-foreground))] md:flex md:flex-col"
          aria-label="Primary"
        >
          <nav class="flex flex-1 flex-col gap-1">
            @for (item of navItems(); track item.path) {
              <a
                [routerLink]="item.path"
                routerLinkActive="!bg-[hsl(var(--sidebar-accent))] !text-[hsl(var(--sidebar-accent-foreground))]"
                class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[hsl(var(--sidebar-foreground)/0.72)] transition-colors hover:bg-[hsl(var(--sidebar-accent))] hover:text-[hsl(var(--sidebar-accent-foreground))]"
              >
                <svg [lucideIcon]="item.icon" class="h-5 w-5 shrink-0"></svg>
                <span>{{ item.label }}</span>
              </a>
            }
          </nav>
          <div
            class="mt-3 border-t border-[hsl(var(--sidebar-border))] pt-3 text-[11px] text-[hsl(var(--sidebar-foreground)/0.6)]"
          >
            <div class="flex items-center justify-between gap-2">
              <span>{{ data.online() ? 'Online' : 'Offline' }}</span>
              <span>{{ data.pendingCount() }} pending</span>
            </div>
          </div>
        </aside>

        <div class="min-w-0 flex-1 pb-24 md:pb-0 md:pl-60">
          <main class="mx-auto w-full max-w-6xl px-3 py-4 sm:px-5">
            <router-outlet />
          </main>
        </div>
      </div>

      <nav
        class="fixed inset-x-0 bottom-0 z-30 border-t bg-[hsl(var(--card)/0.97)] backdrop-blur md:hidden"
        aria-label="Primary"
      >
        <div
          class="mx-auto grid max-w-3xl"
          [style.gridTemplateColumns]="
            'repeat(' + navItems().length + ', minmax(0,1fr))'
          "
        >
          @for (item of navItems(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="!text-[hsl(var(--primary))]"
              class="flex flex-col items-center gap-1 px-1 py-2.5 text-[10px] font-semibold text-[hsl(var(--muted-foreground))]"
            >
              <svg [lucideIcon]="item.icon" class="h-5 w-5"></svg>
              <span class="max-w-full truncate">{{ item.shortLabel }}</span>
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
      shortLabel: 'Home',
      path: '/home',
      icon: LucideHouse,
      roles: ['owner', 'waiter', 'chef'],
    },
    {
      label: 'Dashboard',
      shortLabel: 'Stats',
      path: '/dashboard',
      icon: LucideLayoutDashboard,
      roles: ['owner'],
    },
    {
      label: 'Orders',
      shortLabel: 'Orders',
      path: '/orders',
      icon: LucideShoppingCart,
      roles: ['owner', 'waiter'],
    },
    {
      label: 'Kitchen',
      shortLabel: 'Kitchen',
      path: '/kitchen',
      icon: LucideChefHat,
      roles: ['owner', 'chef'],
    },
    {
      label: 'Menu & QR',
      shortLabel: 'Menu',
      path: '/menu',
      icon: LucideUtensilsCrossed,
      roles: ['owner', 'waiter', 'chef'],
    },
    {
      label: 'Payments',
      shortLabel: 'Pay',
      path: '/payments',
      icon: LucideCreditCard,
      roles: ['owner', 'waiter'],
    },
    {
      label: 'Feedback',
      shortLabel: 'Reviews',
      path: '/feedback',
      icon: LucideStar,
      roles: ['owner'],
    },
    {
      label: 'Settings',
      shortLabel: 'Settings',
      path: '/settings',
      icon: LucideSettings,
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

  toggleNotices() {
    this.showNotices.update((value) => !value);
  }

  async logout() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
