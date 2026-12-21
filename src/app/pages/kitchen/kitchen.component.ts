import { DatePipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import type { Order, OrderStatus } from '../../../common';
import { DataService, NotifyService } from '../../services';

@Component({
  selector: 'mathe-kitchen',
  standalone: true,
  imports: [DatePipe, FormsModule],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
        >
          Kitchen
        </p>
        <h1 class="ui-page-title mt-1 text-2xl font-bold">Order queue</h1>
        <p class="ui-page-subtitle mt-1 text-sm">
          Update preparation status and set ETAs for waiters.
        </p>
      </div>

      <div class="flex gap-2 overflow-x-auto pb-1">
        @for (s of tabs; track s.value) {
          <button
            type="button"
            (click)="activeTab = s.value"
            class="shrink-0 rounded-full px-3 py-2 text-xs font-semibold border"
            [class]="
              activeTab === s.value
                ? 'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] border-transparent'
                : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))]'
            "
          >
            {{ s.label }} ({{ count(s.value) }})
          </button>
        }
      </div>

      @if (filtered().length === 0) {
        <div
          class="ui-card p-8 text-center text-sm text-[hsl(var(--muted-foreground))]"
        >
          No orders in this view.
        </div>
      } @else {
        <div class="space-y-3">
          @for (o of filtered(); track o.id) {
            <div class="ui-card p-4">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="flex flex-wrap items-center gap-2 font-semibold">
                    @if (o.orderType === 'delivery') {
                      <span class="ui-badge in_transit">Delivery</span>
                    } @else if (o.orderType === 'pickup') {
                      <span class="ui-badge assigned">Pickup</span>
                    } @else {
                      <span>Table {{ o.tableNumber }}</span>
                    }
                    <span
                      class="text-xs font-normal text-[hsl(var(--muted-foreground))]"
                      >{{ o.trackingCode || '#' + o.id.slice(-6) }}</span
                    >
                  </div>
                  <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                    {{ o.createdAt | date: 'shortTime' }} ·
                    {{ o.waiterName || 'Unassigned waiter' }}
                  </div>
                </div>
                <span class="ui-badge" [class]="o.status">{{ o.status }}</span>
              </div>

              <div class="mt-3 space-y-1.5">
                @for (i of o.items; track i.menuItemId + i.name) {
                  <div class="flex items-center justify-between gap-3 text-sm">
                    <span
                      ><span class="font-semibold">{{ i.quantity }}×</span>
                      {{ i.name }}</span
                    >
                    <span class="text-xs text-[hsl(var(--muted-foreground))]">{{
                      i.chefName
                    }}</span>
                  </div>
                }
              </div>

              @if (o.notes) {
                <div
                  class="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800"
                >
                  Note: {{ o.notes }}
                </div>
              }

              <div class="mt-3 flex items-center gap-2">
                <label
                  class="text-xs font-semibold text-[hsl(var(--muted-foreground))]"
                  [attr.for]="'eta-' + o.id"
                  >ETA (min)</label
                >
                <input
                  [attr.id]="'eta-' + o.id"
                  class="ui-input !w-24 !py-2"
                  type="number"
                  min="1"
                  [ngModel]="o.etaMinutes ?? ''"
                  (ngModelChange)="setEta(o, $event)"
                  placeholder="e.g. 15"
                />
                <span class="text-xs text-[hsl(var(--muted-foreground))]">{{
                  o.etaMinutes ? o.etaMinutes + ' min' : 'No ETA'
                }}</span>
              </div>

              <div class="mt-4 flex flex-wrap gap-2">
                @if (o.status === 'pending') {
                  <button
                    class="ui-btn !px-3 !py-2 text-xs"
                    type="button"
                    (click)="setStatus(o, 'preparing')"
                  >
                    Start preparing
                  </button>
                  <button
                    class="ui-btn-danger !px-3 !py-2 text-xs"
                    type="button"
                    (click)="setStatus(o, 'cancelled')"
                  >
                    Cancel
                  </button>
                }
                @if (o.status === 'preparing') {
                  <button
                    class="ui-btn !px-3 !py-2 text-xs"
                    style="background:hsl(var(--accent));color:hsl(var(--accent-foreground))"
                    type="button"
                    (click)="setStatus(o, 'ready')"
                  >
                    Mark ready
                  </button>
                }
                @if (o.status === 'ready') {
                  <span class="text-xs text-[hsl(var(--muted-foreground))]"
                    >Waiting for waiter to serve.</span
                  >
                }
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class KitchenComponent implements OnDestroy {
  readonly data = inject(DataService);
  private readonly notify = inject(NotifyService);
  readonly orders = toSignal(this.data.orders$, {
    initialValue: this.data.orders,
  });

  readonly tabs: { value: OrderStatus | 'all'; label: string }[] = [
    { value: 'pending', label: 'Pending' },
    { value: 'preparing', label: 'Preparing' },
    { value: 'ready', label: 'Ready' },
    { value: 'all', label: 'All active' },
  ];
  activeTab: OrderStatus | 'all' = 'pending';

  ngOnDestroy() {
    this.data.ngOnDestroy();
  }

  readonly active = computed(() =>
    this.orders().filter((o) =>
      ['pending', 'preparing', 'ready'].includes(o.status)
    )
  );
  filtered(): Order[] {
    return this.activeTab === 'all'
      ? this.active()
      : this.active().filter((o) => o.status === this.activeTab);
  }
  count(status: OrderStatus | 'all'): number {
    return status === 'all'
      ? this.active().length
      : this.active().filter((o) => o.status === status).length;
  }

  async setStatus(order: Order, status: OrderStatus) {
    await this.data.updateOrderStatus(order.id, status, order.etaMinutes);
    this.notify.info(`Order moved to ${status}.`);
  }

  async setEta(order: Order, value: string | number) {
    const n = Number(value);
    const eta = Number.isFinite(n) && n > 0 ? n : null;
    await this.data.updateOrderStatus(order.id, order.status, eta);
  }
}
