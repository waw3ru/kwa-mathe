import type { OnDestroy } from '@angular/core';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideLogIn,
  LucidePackage,
  LucideShoppingBag,
  LucideUtensils,
} from '@lucide/angular';

import { AuthService, ThemeService } from '../../services';
import { ThemeToggleComponent } from '../../ui/theme-toggle.component';

@Component({
  selector: 'mathe-public-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ThemeToggleComponent,
    LucideLogIn,
    LucidePackage,
    LucideShoppingBag,
    LucideUtensils,
  ],
  template: `
    <div class="min-h-screen bg-[hsl(var(--background))]">
      <header
        class="sticky top-0 z-30 w-full border-b bg-[hsl(var(--card)/0.94)] backdrop-blur"
      >
        <div
          class="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-3 sm:px-5"
        >
          <a
            routerLink="/order"
            class="flex min-w-0 items-center gap-2.5"
            aria-label="Order online home"
          >
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xs font-bold"
              [style.background]="brand().primaryColor"
              style="color:#f6f3ea"
            >
              @if (brand().logoUrl) {
                <img
                  [src]="brand().logoUrl"
                  alt=""
                  class="h-full w-full object-cover"
                />
              } @else {
                <span>{{ initials() }}</span>
              }
            </span>
            <span
              class="truncate text-sm font-bold text-[hsl(var(--foreground))]"
              style="font-family:var(--font-display)"
            >
              {{ brand().brandName }}
            </span>
          </a>

          <nav
            class="hidden items-center gap-1 sm:flex"
            aria-label="Customer navigation"
          >
            <a
              routerLink="/order"
              routerLinkActive="!bg-[hsl(var(--secondary))] !text-[hsl(var(--secondary-foreground))]"
              class="ui-btn-ghost text-xs font-semibold"
            >
              <svg lucideShoppingBag class="h-4 w-4"></svg>
              <span>Order</span>
            </a>
            <a
              routerLink="/track"
              routerLinkActive="!bg-[hsl(var(--secondary))] !text-[hsl(var(--secondary-foreground))]"
              class="ui-btn-ghost text-xs font-semibold"
            >
              <svg lucidePackage class="h-4 w-4"></svg>
              <span>Track order</span>
            </a>
            <a
              routerLink="/menu/print"
              class="ui-btn-ghost text-xs font-semibold"
            >
              <svg lucideUtensils class="h-4 w-4"></svg>
              <span>Menu</span>
            </a>
          </nav>

          <div class="flex items-center gap-1.5">
            <mathe-theme-toggle />
            @if (isAuthenticated()) {
              <a routerLink="/home" class="ui-btn !px-3 !py-2 text-xs">
                Staff portal
              </a>
            } @else {
              <a
                routerLink="/login"
                class="ui-btn-secondary !px-3 !py-2 text-xs"
              >
                <svg lucideLogIn class="h-4 w-4"></svg>
                <span class="hidden sm:inline">Staff sign in</span>
              </a>
            }
          </div>
        </div>

        <nav
          class="flex items-center justify-center gap-1 border-t px-3 py-1.5 sm:hidden"
          aria-label="Customer mobile navigation"
        >
          <a
            routerLink="/order"
            routerLinkActive="!bg-[hsl(var(--secondary))] !text-[hsl(var(--secondary-foreground))]"
            class="ui-btn-ghost flex-1 justify-center !py-1.5 text-xs font-semibold"
          >
            <svg lucideShoppingBag class="h-3.5 w-3.5"></svg>
            <span>Order</span>
          </a>
          <a
            routerLink="/track"
            routerLinkActive="!bg-[hsl(var(--secondary))] !text-[hsl(var(--secondary-foreground))]"
            class="ui-btn-ghost flex-1 justify-center !py-1.5 text-xs font-semibold"
          >
            <svg lucidePackage class="h-3.5 w-3.5"></svg>
            <span>Track</span>
          </a>
          <a
            routerLink="/menu/print"
            class="ui-btn-ghost flex-1 justify-center !py-1.5 text-xs font-semibold"
          >
            <svg lucideUtensils class="h-3.5 w-3.5"></svg>
            <span>Menu</span>
          </a>
        </nav>
      </header>

      <main class="mx-auto w-full max-w-6xl px-3 py-5 sm:px-5">
        <router-outlet />
      </main>
    </div>
  `,
})
export class PublicLayoutComponent implements OnDestroy {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);

  readonly brand = toSignal(this.theme.settings$, {
    initialValue: this.theme.current,
  });
  readonly isAuthenticated = toSignal(this.auth.isAuthenticated$, {
    initialValue: this.auth.isAuthenticated,
  });

  ngOnDestroy() {
    this.auth.ngOnDestroy();
  }

  initials(): string {
    const name = this.brand().brandName || 'KM';
    const parts = name.split(/\s+/).filter(Boolean);
    return (
      parts
        .slice(0, 2)
        .map((p) => p[0])
        .join('') || 'KM'
    ).toUpperCase();
  }
}
