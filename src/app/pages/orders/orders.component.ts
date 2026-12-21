import { CurrencyPipe, DatePipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import type { OrderItem, OrderType } from '../../../common';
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
          class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
        >
          Service
        </p>
        <h1 class="ui-page-title mt-1 text-2xl font-bold">Orders</h1>
        <p class="ui-page-subtitle mt-1 text-sm">
          Take customer orders and send them to the kitchen.
        </p>
      </div>

      <div class="ui-card space-y-4 p-4">
        <div class="text-sm font-semibold">New order</div>

        <fieldset class="space-y-1.5">
          <legend class="ui-label">Order type</legend>
          <div class="grid grid-cols-3 gap-2">
            @for (opt of orderTypes; track opt.value) {
              <label
                class="flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                [class]="
                  orderType === opt.value
                    ? 'border-transparent bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                    : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))]'
                "
              >
                <input
                  type="radio"
                  name="orderType"
                  class="sr-only"
                  [value]="opt.value"
                  [checked]="orderType === opt.value"
                  (change)="orderType = opt.value"
                />
                <span>{{ opt.label }}</span>
              </label>
            }
          </div>
        </fieldset>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="ui-label" for="ord-table">
              {{ orderType === 'dine-in' ? 'Table' : 'Reference / Table' }}
            </label>
            <input
              id="ord-table"
              class="ui-input"
              [(ngModel)]="tableNumber"
              [placeholder]="
                orderType === 'delivery'
                  ? 'DELIVERY'
                  : orderType === 'pickup'
                    ? 'PICKUP'
                    : 'e.g. T4'
              "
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
              type="tel"
              [(ngModel)]="customerPhone"
              placeholder="07..."
            />
          </div>
        </div>

        @if (orderType === 'delivery') {
          <div class="space-y-3 rounded-xl bg-[hsl(var(--muted))] p-3">
            <div>
              <label class="ui-label" for="ord-del-address">
                Delivery address <span aria-hidden="true">*</span>
              </label>
              <textarea
                id="ord-del-address"
                class="ui-input min-h-[64px]"
                [(ngModel)]="deliveryAddress"
                autocomplete="street-address"
                placeholder="Estate, street, building, house/apartment..."
              ></textarea>
            </div>
            <div>
              <label class="ui-label" for="ord-del-notes">
                Delivery instructions
              </label>
              <input
                id="ord-del-notes"
                class="ui-input"
                [(ngModel)]="deliveryNotes"
                placeholder="Gate code, landmark..."
              />
            </div>
          </div>
        }

        <div>
          <label class="ui-label" for="ord-waiter">Waiter</label>
          @if (isOwner()) {
            <mathe-search-select
              inputId="ord-waiter"
              [options]="waiterOptions()"
              [ngModel]="waiterName"
              (ngModelChange)="waiterName = $event"
              placeholder="Select waiter"
              searchPlaceholder="Search waiters…"
            />
          } @else {
            <input
              id="ord-waiter"
              class="ui-input opacity-80"
              [value]="waiterName"
              readonly
            />
          }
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
                inputId="ord-item"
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
            role="alert"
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
          <h2 class="ui-section-title text-sm font-semibold">Active orders</h2>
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
                  <div class="flex flex-wrap items-center gap-2 font-semibold">
                    <span>Table {{ o.tableNumber }}</span>
                    @if (o.trackingCode) {
                      <span class="ui-badge">{{ o.trackingCode }}</span>
                    } @else {
                      <span
                        class="text-xs font-normal text-[hsl(var(--muted-foreground))]"
                        >#{{ o.id.slice(-6) }}</span
                      >
                    }
                    @if (o.orderType && o.orderType !== 'dine-in') {
                      <span class="ui-badge">{{ o.orderType }}</span>
                    }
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
export class OrdersComponent implements OnDestroy {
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
  readonly isOwner = toSignal(this.auth.isOwner$, {
    initialValue: this.auth.isOwner,
  });

  readonly orderTypes: { value: OrderType; label: string }[] = [
    { value: 'dine-in', label: 'Dine-in' },
    { value: 'pickup', label: 'Pickup' },
    { value: 'delivery', label: 'Delivery' },
  ];

  orderType: OrderType = 'dine-in';
  tableNumber = '';
  customerName = '';
  customerPhone = '';
  deliveryAddress = '';
  deliveryNotes = '';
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
  readonly visibleOrders = computed(() => {
    if (this.isOwner()) return this.orders();
    const me = (this.auth.displayName || '').trim().toLowerCase();
    return this.orders().filter((o) => {
      const owner = (o.waiterName || '').trim().toLowerCase();
      return !owner || owner === 'online' || owner === me;
    });
  });
  readonly filteredOrders = computed(() => {
    const filter = this.statusFilter();
    return filter === 'all'
      ? this.visibleOrders()
      : this.visibleOrders().filter((o) => o.status === filter);
  });
  readonly pagedRecent = computed(() => {
    const start = (this.recentPage() - 1) * this.recentPageSize;
    return this.filteredOrders().slice(start, start + this.recentPageSize);
  });

  readonly draftTotal = computed(() =>
    this.draftItems().reduce((s, i) => s + i.price * i.quantity, 0)
  );
  readonly activeOrders = computed(() =>
    this.visibleOrders().filter(
      (o) => !['completed', 'cancelled'].includes(o.status)
    )
  );

  constructor() {
    if (this.auth.isOwner) {
      void this.loadWaiters();
    }
  }

  ngOnDestroy() {
    this.data.ngOnDestroy();
    this.auth.ngOnDestroy();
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
    const resolvedTable =
      this.tableNumber.trim() ||
      (this.orderType === 'delivery'
        ? 'DELIVERY'
        : this.orderType === 'pickup'
          ? 'PICKUP'
          : '');
    if (!resolvedTable) {
      this.error.set('Table number is required.');
      return;
    }
    if (this.orderType === 'delivery' && !this.deliveryAddress.trim()) {
      this.error.set('Delivery address is required for delivery orders.');
      return;
    }
    if (this.draftItems().length === 0) {
      this.error.set('Add at least one menu item.');
      return;
    }
    this.saving.set(true);
    try {
      await this.data.createOrder({
        tableNumber: resolvedTable,
        customerName: this.customerName.trim(),
        customerPhone: this.customerPhone.trim(),
        partySize: Math.max(1, Number(this.partySize) || 1),
        waiterName: this.waiterName.trim() || this.auth.displayName,
        notes: this.notes.trim(),
        items: this.draftItems(),
        orderType: this.orderType,
        deliveryAddress: this.deliveryAddress.trim(),
        deliveryNotes: this.deliveryNotes.trim(),
        source: 'staff',
      });
      this.notify.success('Order sent to kitchen.');
      this.tableNumber = '';
      this.customerName = '';
      this.customerPhone = '';
      this.deliveryAddress = '';
      this.deliveryNotes = '';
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
    const order = this.orders().find((o) => o.id === orderId);
    const shouldClaim =
      !this.isOwner() &&
      order &&
      (!order.waiterName || order.waiterName.toLowerCase() === 'online');
    await this.data.updateOrderStatus(
      orderId,
      'served',
      null,
      shouldClaim ? this.auth.displayName : undefined
    );
    this.notify.info('Order marked as served.');
  }

  goToPay(orderId: string) {
    void this.router.navigate(['/payments'], { queryParams: { orderId } });
  }

  summarize(items: OrderItem[]): string {
    return items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
  }
}
