import type { OnDestroy } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucidePackage, LucideShoppingBag } from '@lucide/angular';

import { AuthService, ThemeService } from '../../services';
import { ThemeToggleComponent } from '../../ui/theme-toggle.component';

@Component({
  selector: 'mathe-login',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    ThemeToggleComponent,
    LucidePackage,
    LucideShoppingBag,
  ],
  template: `
    <div class="min-h-screen bg-[hsl(var(--background))] px-4 py-8">
      <div
        class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center"
      >
        <div class="mb-2 flex justify-end">
          <mathe-theme-toggle />
        </div>
        <div class="mb-8 text-center">
          <div
            class="mx-auto mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-3xl text-lg font-bold"
            [style.background]="brand().primaryColor"
            style="color:#f6f3ea"
          >
            @if (brand().logoUrl) {
              <img
                [src]="brand().logoUrl"
                alt="logo"
                class="h-full w-full object-cover"
              />
            } @else {
              <span>KM</span>
            }
          </div>
          <h1 class="ui-page-title block text-3xl font-bold leading-tight">
            Sign in
          </h1>
          <p class="ui-page-subtitle mt-2 text-sm">
            Manage orders, kitchen, and service for
            {{ brand().brandName || 'Kwa Mathe' }}.
          </p>
        </div>

        <div class="ui-card p-5">
          <div class="space-y-4">
            <div>
              <label class="ui-label" for="email">Email</label>
              <input
                id="email"
                class="ui-input"
                type="email"
                [(ngModel)]="email"
                placeholder="you@example.com"
                autocomplete="username"
              />
            </div>
            <div>
              <label class="ui-label" for="password">Password</label>
              <input
                id="password"
                class="ui-input"
                type="password"
                [(ngModel)]="password"
                placeholder="Your password"
                autocomplete="current-password"
              />
            </div>
            @if (error()) {
              <div
                class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {{ error() }}
              </div>
            }
            <button
              class="ui-btn w-full"
              type="button"
              (click)="submit()"
              [disabled]="loading()"
            >
              {{ loading() ? 'Signing in…' : 'Sign in' }}
            </button>
          </div>
        </div>

        <section
          class="ui-card mt-5 space-y-3 p-4"
          aria-label="Customer options"
        >
          <p
            class="text-center text-xs font-semibold uppercase tracking-[0.14em] text-[hsl(var(--muted-foreground))]"
          >
            Ordering as a customer?
          </p>
          <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a routerLink="/order" class="ui-btn min-h-12 w-full">
              <svg lucideShoppingBag class="h-4 w-4 shrink-0"></svg>
              <span>Order online</span>
            </a>
            <a routerLink="/track" class="ui-btn-secondary min-h-12 w-full">
              <svg lucidePackage class="h-4 w-4 shrink-0"></svg>
              <span>Track order</span>
            </a>
          </div>
        </section>

        <p class="ui-page-subtitle mt-4 text-center text-xs">
          Staff accounts are created by the owner. Check your email invite if
          you're new.
        </p>
      </div>
    </div>
  `,
})
export class LoginComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly theme = inject(ThemeService);
  readonly brand = toSignal(this.theme.settings$, {
    initialValue: this.theme.current,
  });

  email = '';
  password = '';
  readonly loading = signal(false);
  readonly error = signal('');

  ngOnDestroy() {
    this.auth.ngOnDestroy();
  }

  async submit() {
    this.error.set('');
    if (!this.email.trim() || !this.password) {
      this.error.set('Email and password are required.');
      return;
    }
    this.loading.set(true);
    try {
      await this.auth.signIn(this.email.trim(), this.password);
      if (this.auth.mustSetPassword) {
        await this.router.navigateByUrl('/set-password');
      } else {
        await this.router.navigateByUrl('/home');
      }
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Could not sign in.');
    } finally {
      this.loading.set(false);
    }
  }
}
