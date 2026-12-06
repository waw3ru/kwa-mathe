import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService, DataService, ThemeService } from '../../services';

@Component({
  selector: 'mathe-home',
  standalone: true,
  imports: [RouterLink, CurrencyPipe],
  template: `
    <div class="space-y-4">
      <div class="ui-card p-5">
        <p
          class="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]"
        >
          Welcome back
        </p>
        <h1
          class="mt-2 text-2xl font-bold"
          style="font-family:var(--font-display)"
        >
          {{ auth.displayName() }}
        </h1>
        <p class="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          {{ greeting() }}
        </p>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Active orders
          </div>
          <div class="mt-2 text-2xl font-bold">{{ activeOrders() }}</div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Menu available
          </div>
          <div class="mt-2 text-2xl font-bold">
            {{ data.availableMenu().length }}
          </div>
        </div>
        @if (auth.isOwner()) {
          <div class="ui-card p-4">
            <div
              class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
            >
              Paid revenue
            </div>
            <div class="mt-2 text-2xl font-bold">
              {{ paidRevenue() | currency: 'KES ' : 'symbol' : '1.0-0' }}
            </div>
          </div>
          <div class="ui-card p-4">
            <div
              class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
            >
              Pending sync
            </div>
            <div class="mt-2 text-2xl font-bold">{{ data.pendingCount() }}</div>
          </div>
        }
      </div>

      <div class="ui-card p-4">
        <div class="mb-3 text-sm font-semibold">Quick actions</div>
        <div class="grid grid-cols-2 gap-2">
          @if (auth.isOwner() || auth.isWaiter()) {
            <a routerLink="/orders" class="ui-btn-secondary justify-start !py-3"
              >Take order</a
            >
            <a
              routerLink="/payments"
              class="ui-btn-secondary justify-start !py-3"
              >Payments</a
            >
          }
          @if (auth.isOwner() || auth.isChef()) {
            <a
              routerLink="/kitchen"
              class="ui-btn-secondary justify-start !py-3"
              >Kitchen</a
            >
          }
          <a routerLink="/menu" class="ui-btn-secondary justify-start !py-3"
            >Menu</a
          >
          @if (auth.isOwner()) {
            <a
              routerLink="/dashboard"
              class="ui-btn-secondary justify-start !py-3"
              >Dashboard</a
            >
            <a
              routerLink="/settings"
              class="ui-btn-secondary justify-start !py-3"
              >Settings</a
            >
          }
          @if (auth.isOwner() || auth.isWaiter()) {
            <a
              routerLink="/feedback"
              class="ui-btn-secondary justify-start !py-3"
              >Feedback</a
            >
          }
        </div>
      </div>

      @if (auth.isOwner() || auth.isChef()) {
        <div class="ui-card p-4">
          <div class="mb-3 flex items-center justify-between">
            <div class="text-sm font-semibold">Kitchen queue</div>
            <a
              routerLink="/kitchen"
              class="text-xs font-semibold text-[hsl(var(--primary))]"
              >Open</a
            >
          </div>
          @if (kitchenQueue().length === 0) {
            <p class="text-sm text-[hsl(var(--muted-foreground))]">
              No orders waiting in the kitchen.
            </p>
          } @else {
            <div class="space-y-2">
              @for (o of kitchenQueue(); track o.id) {
                <div
                  class="flex items-center justify-between gap-3 rounded-xl bg-[hsl(var(--muted))] px-3 py-2"
                >
                  <div class="min-w-0">
                    <div class="text-sm font-medium">
                      Table {{ o.tableNumber }}
                    </div>
                    <div
                      class="truncate text-xs text-[hsl(var(--muted-foreground))]"
                    >
                      {{ o.items.length }} item(s) ·
                      {{ o.waiterName || 'Unassigned' }}
                    </div>
                  </div>
                  <span class="ui-badge" [class]="o.status">{{
                    o.status
                  }}</span>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class HomeComponent {
  readonly auth = inject(AuthService);
  readonly data = inject(DataService);
  readonly theme = inject(ThemeService);

  readonly activeOrders = computed(
    () =>
      this.data
        .orders()
        .filter((o) =>
          ['pending', 'preparing', 'ready', 'served'].includes(o.status)
        ).length
  );
  readonly kitchenQueue = computed(() =>
    this.data
      .orders()
      .filter((o) => ['pending', 'preparing', 'ready'].includes(o.status))
      .slice(0, 5)
  );
  readonly paidRevenue = computed(() =>
    this.data
      .payments()
      .flatMap((p) => p.parts)
      .filter((p) => p.status === 'paid' || p.status === 'reconciled')
      .reduce((s, p) => s + p.amount, 0)
  );

  greeting(): string {
    if (this.auth.isOwner())
      return 'Here is what is happening across your business today.';
    if (this.auth.isChef())
      return 'Focus on the kitchen queue and keep orders moving.';
    return 'Take orders, serve customers, and keep service smooth.';
  }
}
