import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import type { OrderItem } from '../../../common';
import { AuthService, DataService, NotifyService } from '../../services';
import { PaginationComponent } from '../../ui/pagination.component';
import { SearchSelectComponent } from '../../ui/search-select.component';

@Component({
  selector: 'mathe-orders',
  standalone: true,
  imports: [
    FormsModule,
    CurrencyPipe,
    DatePipe,
    PaginationComponent,
    SearchSelectComponent,
  ],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]"
        >
          Service
        </p>
        <h1
          class="mt-1 text-2xl font-bold"
          style="font-family:var(--font-display)"
        >
          Orders
        </h1>
        <p class="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Take customer orders and send them to the kitchen.
        </p>
      </div>

      <div class="ui-card p-4 space-y-4">
        <div class="text-sm font-semibold">New order</div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="ui-label" for="ord-table">Table</label>
            <input
              id="ord-table"
              class="ui-input"
              [(ngModel)]="tableNumber"
              placeholder="e.g. T4"
            />
          </div>
          <div>
            <label class="ui-label" for="ord-party">Party size</label>
            <input
              id="ord-party"
              class="ui-input"
              type="number"
              min="1"
              [(ngModel)]="partySize"
            />
          </div>
          <div>
            <label class="ui-label" for="ord-name">Customer name</label>
            <input
              id="ord-name"
              class="ui-input"
              [(ngModel)]="customerName"
              placeholder="Optional"
            />
          </div>
          <div>
            <label class="ui-label" for="ord-phone">Phone</label>
            <input
              id="ord-phone"
              class="ui-input"
              [(ngModel)]="customerPhone"
              placeholder="07..."
            />
          </div>
        </div>
        <div>
          <label class="ui-label" for="ord-waiter">Waiter</label>
          <mathe-search-select
            [options]="waiterOptions()"
            [ngModel]="waiterName"
            (ngModelChange)="waiterName = $event"
            placeholder="Select waiter"
            searchPlaceholder="Search waiters…"
          />
        </div>
        <div>
          <label class="ui-label" for="ord-notes">Notes</label>
          <input
            id="ord-notes"
            class="ui-input"
            [(ngModel)]="notes"
            placeholder="Allergies, requests..."
          />
        </div>

        <div class="border-t pt-3">
          <label class="ui-label" for="ord-item">Add menu item</label>
          <div class="flex gap-2">
            <div class="min-w-0 flex-1">
              <mathe-search-select
                [options]="menuOptions()"
                [ngModel]="selectedMenuId"
                (ngModelChange)="selectedMenuId = $event"
                placeholder="Select available item"
                searchPlaceholder="Search the menu…"
              />
            </div>
            <input
              class="ui-input !w-20"
              type="number"
              min="1"
              [(ngModel)]="selectedQty"
              aria-label="Quantity"
            />
            <button class="ui-btn-secondary" type="button" (click)="addItem()">
              Add To Order
            </button>
          </div>
        </div>

        @if (draftItems().length > 0) {
          <div class="space-y-2">
            @for (it of draftItems(); track it.menuItemId; let i = $index) {
              <div
                class="flex items-center justify-between gap-3 rounded-xl bg-[hsl(var(--muted))] px-3 py-2"
              >
                <div class="min-w-0">
                  <div class="text-sm font-medium">
                    {{ it.name }}
                    <span class="text-[hsl(var(--muted-foreground))]"
                      >x{{ it.quantity }}</span
                    >
                  </div>
                  <div class="text-xs text-[hsl(var(--muted-foreground))]">
                    {{ it.chefName }}
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <span class="text-sm font-semibold">{{
                    it.price * it.quantity
                      | currency: 'KES ' : 'symbol' : '1.0-0'
                  }}</span>
                  <button
                    class="text-xs font-semibold text-red-600"
                    type="button"
                    (click)="removeItem(i)"
                  >
                    Remove
                  </button>
                </div>
              </div>
            }
            <div
              class="flex items-center justify-between pt-1 text-sm font-semibold"
            >
              <span>Total</span
              ><span>{{
                draftTotal() | currency: 'KES ' : 'symbol' : '1.0-0'
              }}</span>
            </div>
          </div>
        } @else {
          <p class="text-sm text-[hsl(var(--muted-foreground))]">
            No items added yet.
          </p>
        }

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
          [disabled]="saving() || draftItems().length === 0"
        >
          {{ saving() ? 'Sending…' : 'Send to kitchen' }}
        </button>
      </div>

      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">Active orders</h2>
          <span class="ui-badge">{{ activeOrders().length }}</span>
        </div>
        @if (activeOrders().length === 0) {
          <div
            class="ui-card p-6 text-center text-sm text-[hsl(var(--muted-foreground))]"
          >
            No active orders.
          </div>
        } @else {
          @for (o of activeOrders(); track o.id) {
            <div class="ui-card p-4">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="font-semibold">
                    Table {{ o.tableNumber }}
                    <span
                      class="text-xs font-normal text-[hsl(var(--muted-foreground))]"
                      >#{{ o.id.slice(-6) }}</span
                    >
                  </div>
                  <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                    {{ o.customerName || 'Walk-in' }} ·
                    {{ o.items.length }} item(s) ·
                    {{ o.waiterName || 'Unassigned' }}
                  </div>
                  <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                    ETA:
                    {{
                      o.etaMinutes !== null && o.etaMinutes > 0
                        ? o.etaMinutes + ' min'
                        : 'not set'
                    }}
                  </div>
                </div>
                <span class="ui-badge" [class]="o.status">{{ o.status }}</span>
              </div>
              <div class="mt-3 flex items-center justify-between gap-2">
                <span class="text-sm font-semibold">{{
                  data.orderTotal(o) | currency: 'KES ' : 'symbol' : '1.0-0'
                }}</span>
                <div class="flex gap-2">
                  @if (o.status === 'ready') {
                    <button
                      class="ui-btn-secondary !px-3 !py-2 text-xs"
                      type="button"
                      (click)="markServed(o.id)"
                    >
                      Mark served
                    </button>
                  }
                  @if (o.status === 'served') {
                    <button
                      class="ui-btn !px-3 !py-2 text-xs"
                      type="button"
                      (click)="goToPay(o.id)"
                    >
                      Request payment
                    </button>
                  }
                </div>
              </div>
            </div>
          }
        }
      </div>

      <div class="ui-card p-4">
        <div class="mb-3 flex items-center justify-between gap-2">
          <div class="text-sm font-semibold">Recent orders</div>
          <div class="w-40">
            <mathe-search-select
              [options]="statusOptions"
              [ngModel]="statusFilter()"
              (ngModelChange)="statusFilter.set($event); recentPage.set(1)"
              placeholder="All statuses"
            />
          </div>
        </div>
        @if (filteredOrders().length === 0) {
          <p class="text-sm text-[hsl(var(--muted-foreground))]">
            No orders yet.
          </p>
        } @else {
          <div class="space-y-3">
            @for (o of pagedRecent(); track o.id) {
              <div
                class="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
              >
                <div class="min-w-0">
                  <div class="text-sm font-medium">
                    Table {{ o.tableNumber }} ·
                    {{ o.customerName || 'Walk-in' }}
                  </div>
                  <div
                    class="truncate text-xs text-[hsl(var(--muted-foreground))]"
                  >
                    {{ summarize(o.items) }}
                  </div>
                </div>
                <div class="text-right">
                  <span class="ui-badge" [class]="o.status">{{
                    o.status
                  }}</span>
                  <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                    {{ o.createdAt | date: 'shortTime' }}
                  </div>
                </div>
              </div>
            }
          </div>
          <mathe-pagination
            [page]="recentPage()"
            [total]="filteredOrders().length"
            [pageSize]="recentPageSize"
            (pageChange)="recentPage.set($event)"
          />
        }
      </div>
    </div>
  `,
})
export class OrdersComponent {
  readonly data = inject(DataService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotifyService);

  readonly orders = toSignal(this.data.orders$, {
    initialValue: this.data.orders,
  });
  readonly menu = toSignal(this.data.menu$, { initialValue: this.data.menu });
  readonly availableMenu = toSignal(this.data.availableMenu$, {
    initialValue: this.data.availableMenu,
  });

  tableNumber = '';
  customerName = '';
  customerPhone = '';
  partySize = 1;
  waiterName = this.auth.displayName;
  readonly waiterOptions = signal([
    { value: this.waiterName, label: this.waiterName },
  ]);
  notes = '';
  selectedMenuId = '';
  selectedQty = 1;
  readonly error = signal('');
  readonly saving = signal(false);
  readonly draftItems = signal<OrderItem[]>([]);
  readonly statusFilter = signal('all');
  readonly recentPage = signal(1);
  readonly recentPageSize = 8;
  readonly statusOptions = [
    { value: 'all', label: 'All statuses' },
    { value: 'pending', label: 'Pending' },
    { value: 'preparing', label: 'Preparing' },
    { value: 'ready', label: 'Ready' },
    { value: 'served', label: 'Served' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
  ];
  readonly menuOptions = computed(() =>
    this.availableMenu().map((m) => ({
      value: m.id,
      label: m.name,
      hint: `${m.category} · KES ${m.price.toLocaleString()}`,
    }))
  );
  readonly filteredOrders = computed(() => {
    const filter = this.statusFilter();
    return filter === 'all'
      ? this.orders()
      : this.orders().filter((o) => o.status === filter);
  });
  readonly pagedRecent = computed(() => {
    const start = (this.recentPage() - 1) * this.recentPageSize;
    return this.filteredOrders().slice(start, start + this.recentPageSize);
  });

  readonly draftTotal = computed(() =>
    this.draftItems().reduce((s, i) => s + i.price * i.quantity, 0)
  );
  readonly activeOrders = computed(() =>
    this.orders().filter((o) => !['completed', 'cancelled'].includes(o.status))
  );

  constructor() {
    void this.loadWaiters();
  }

  private async loadWaiters() {
    try {
      const { users } = await this.auth.apiFetch<{
        users: {
          name: string;
          email: string;
          role: 'waiter' | 'chef' | null;
          status: 'hired' | 'suspended' | 'fired';
          on_leave: boolean;
        }[];
      }>('/users');
      const waiters = users
        .filter(
          (user) =>
            user.role === 'waiter' && user.status === 'hired' && !user.on_leave
        )
        .map((user) => ({
          value: user.name || user.email,
          label: user.name || user.email,
          ...(user.name ? { hint: user.email } : {}),
        }));
      this.waiterOptions.set([
        ...new Map(
          [{ value: this.waiterName, label: this.waiterName }, ...waiters].map(
            (option) => [option.value, option]
          )
        ).values(),
      ]);
    } catch (e: unknown) {
      this.notify.error(
        e instanceof Error ? e.message : 'Could not load waiters.'
      );
    }
  }

  addItem() {
    const menu = this.menu().find((m) => m.id === this.selectedMenuId);
    if (!menu || this.selectedQty < 1) return;
    this.draftItems.update((items) => {
      const existing = items.find((i) => i.menuItemId === menu.id);
      if (existing)
        return items.map((i) =>
          i.menuItemId === menu.id
            ? { ...i, quantity: i.quantity + this.selectedQty }
            : i
        );
      return [
        ...items,
        {
          menuItemId: menu.id,
          name: menu.name,
          price: menu.price,
          quantity: this.selectedQty,
          chefName: menu.chefName,
        },
      ];
    });
    this.selectedMenuId = '';
    this.selectedQty = 1;
  }

  removeItem(index: number) {
    this.draftItems.update((items) => items.filter((_, i) => i !== index));
  }

  async submit() {
    this.error.set('');
    if (!this.tableNumber.trim()) {
      this.error.set('Table number is required.');
      return;
    }
    if (this.draftItems().length === 0) {
      this.error.set('Add at least one menu item.');
      return;
    }
    this.saving.set(true);
    try {
      await this.data.createOrder({
        tableNumber: this.tableNumber.trim(),
        customerName: this.customerName.trim(),
        customerPhone: this.customerPhone.trim(),
        partySize: Math.max(1, Number(this.partySize) || 1),
        waiterName: this.waiterName.trim() || this.auth.displayName,
        notes: this.notes.trim(),
        items: this.draftItems(),
      });
      this.notify.success('Order sent to kitchen.');
      this.tableNumber = '';
      this.customerName = '';
      this.customerPhone = '';
      this.partySize = 1;
      this.notes = '';
      this.draftItems.set([]);
    } catch (e: unknown) {
      this.error.set(
        e instanceof Error ? e.message : 'Could not create order.'
      );
    } finally {
      this.saving.set(false);
    }
  }

  async markServed(orderId: string) {
    await this.data.updateOrderStatus(orderId, 'served', null);
    this.notify.info('Order marked as served.');
  }

  goToPay(orderId: string) {
    void this.router.navigate(['/payments'], { queryParams: { orderId } });
  }

  summarize(items: OrderItem[]): string {
    return items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
  }
}
