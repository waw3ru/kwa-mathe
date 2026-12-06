import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from '../../services';

@Component({
  selector: 'mathe-set-password',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="min-h-screen bg-[hsl(var(--background))] px-4 py-8">
      <div
        class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center"
      >
        <div class="mb-8">
          <p
            class="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--muted-foreground))]"
          >
            Welcome
          </p>
          <h1
            class="mt-2 text-3xl font-bold text-[hsl(var(--foreground))]"
            style="font-family:var(--font-display)"
          >
            Set your password
          </h1>
          <p class="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
            For security, choose a strong password before continuing.
          </p>
        </div>

        <div class="ui-card p-5">
          <div class="space-y-4">
            <div>
              <label class="ui-label" for="pw">New password</label>
              <input
                id="pw"
                class="ui-input"
                type="password"
                [(ngModel)]="password"
                autocomplete="new-password"
                placeholder="Create a password"
              />
            </div>
            <div>
              <label class="ui-label" for="pw2">Confirm password</label>
              <input
                id="pw2"
                class="ui-input"
                type="password"
                [(ngModel)]="confirm"
                autocomplete="new-password"
                placeholder="Repeat password"
              />
            </div>

            <div
              class="rounded-xl bg-[hsl(var(--muted))] p-3 text-xs text-[hsl(var(--muted-foreground))]"
            >
              <p class="mb-2 font-semibold text-[hsl(var(--foreground))]">
                Password must include
              </p>
              <ul class="space-y-1">
                <li [class]="hasMinLen() ? 'text-[#2f6a3a]' : ''">
                  {{ hasMinLen() ? '✓' : '•' }} More than 8 characters
                </li>
                <li [class]="hasTwoNumbers() ? 'text-[#2f6a3a]' : ''">
                  {{ hasTwoNumbers() ? '✓' : '•' }} At least 2 numbers
                </li>
                <li [class]="hasUpper() ? 'text-[#2f6a3a]' : ''">
                  {{ hasUpper() ? '✓' : '•' }} At least 1 uppercase letter
                </li>
                <li [class]="hasSymbol() ? 'text-[#2f6a3a]' : ''">
                  {{ hasSymbol() ? '✓' : '•' }} At least 1 symbol
                </li>
                <li [class]="matches() ? 'text-[#2f6a3a]' : ''">
                  {{ matches() ? '✓' : '•' }} Passwords match
                </li>
              </ul>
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
              [disabled]="loading() || !valid()"
            >
              {{ loading() ? 'Saving…' : 'Save password' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SetPasswordComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  password = '';
  confirm = '';
  readonly loading = signal(false);
  readonly error = signal('');

  hasMinLen = () => this.password.length > 8;
  hasTwoNumbers = () => (this.password.match(/\d/g) || []).length >= 2;
  hasUpper = () => /[A-Z]/.test(this.password);
  hasSymbol = () => /[^A-Za-z0-9]/.test(this.password);
  matches = () => this.password.length > 0 && this.password === this.confirm;
  valid = () =>
    this.hasMinLen() &&
    this.hasTwoNumbers() &&
    this.hasUpper() &&
    this.hasSymbol() &&
    this.matches();

  async submit() {
    this.error.set('');
    if (!this.valid()) {
      this.error.set('Please meet all password requirements.');
      return;
    }
    this.loading.set(true);
    try {
      await this.auth.updatePassword(this.password);
      await this.router.navigateByUrl('/home');
    } catch (e: unknown) {
      this.error.set(
        e instanceof Error ? e.message : 'Could not update password.'
      );
    } finally {
      this.loading.set(false);
    }
  }
}
