import { CurrencyPipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  LucideCheck,
  LucideCheckCircle2,
  LucideCopy,
  LucideMinus,
  LucidePackage,
  LucidePlus,
  LucideSearch,
  LucideShoppingBag,
} from '@lucide/angular';

import type { MenuItem, OrderItem, OrderType } from '../../../common';
import { DataService, NotifyService, ThemeService } from '../../services';

@Component({
  selector: 'mathe-public-order',
  standalone: true,
  imports: [
    FormsModule,
    CurrencyPipe,
    RouterLink,
    LucideCheck,
    LucideCheckCircle2,
    LucideCopy,
    LucideMinus,
    LucidePackage,
    LucidePlus,
    LucideSearch,
    LucideShoppingBag,
  ],
  template: `
    <div class="space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p
            class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
          >
            {{ brand().brandName }}
          </p>
          <h1 class="ui-page-title mt-1 text-3xl font-bold">Place an order</h1>
          <p class="ui-page-subtitle mt-1 text-sm">
            Freshly prepared for delivery, pickup, or dine-in. No account
            required.
          </p>
        </div>
        <a routerLink="/track" class="ui-btn-secondary !px-3 !py-2 text-xs">
          <svg lucidePackage class="h-4 w-4"></svg>
          <span>Track existing order</span>
        </a>
      </div>

      @if (recentOrders().length > 0 && !confirmedCode()) {
        <div class="ui-card flex flex-wrap items-center gap-2 p-3">
          <span
            class="text-xs font-semibold text-[hsl(var(--muted-foreground))]"
          >
            Recent orders:
          </span>
          @for (ref of recentOrders(); track ref.trackingCode) {
            <a
              [routerLink]="['/track', ref.trackingCode]"
              class="inline-flex items-center gap-1 rounded-full border bg-[hsl(var(--muted))] px-3 py-1 text-xs font-semibold hover:bg-[hsl(var(--secondary))]"
            >
              <span>{{ ref.trackingCode }}</span>
              <span class="capitalize text-[hsl(var(--muted-foreground))]">
                · {{ ref.orderType }}
              </span>
            </a>
          }
        </div>
      }

      @if (confirmedCode(); as code) {
        <section
          class="ui-card mx-auto max-w-lg space-y-4 p-6 text-center"
          role="status"
          aria-live="polite"
        >
          <div
            class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
          >
            <svg lucideCheckCircle2 class="h-7 w-7"></svg>
          </div>
          <h2 class="ui-section-title text-2xl font-bold">Order received!</h2>
          <p class="text-sm text-[hsl(var(--muted-foreground))]">
            Save your tracking code to follow kitchen prep and delivery status
            in real time.
          </p>
          <div
            class="rounded-2xl border bg-[hsl(var(--muted))] px-4 py-3 text-center"
          >
            <div
              class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
            >
              Tracking code
            </div>
            <div class="mt-1 text-2xl font-bold tracking-widest">
              {{ code }}
            </div>
          </div>
          <div class="text-sm font-semibold">
            Order total:
            {{ confirmedTotal() | currency: 'KES ' : 'symbol' : '1.0-0' }}
          </div>
          <div class="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              class="ui-btn-secondary"
              (click)="copyCode(code)"
            >
              @if (copied()) {
                <svg lucideCheck class="h-4 w-4"></svg>
                <span>Copied</span>
              } @else {
                <svg lucideCopy class="h-4 w-4"></svg>
                <span>Copy code</span>
              }
            </button>
            <a [routerLink]="['/track', code]" class="ui-btn">
              Track order &amp; delivery
            </a>
            <button
              type="button"
              class="ui-btn-ghost w-full text-xs"
              (click)="startNewOrder()"
            >
              Place another order
            </button>
          </div>
        </section>
      } @else {
        <div class="grid gap-5 lg:grid-cols-[1fr_24rem]">
          <section class="space-y-4">
            <search class="block">
              <div class="relative">
                <svg
                  lucideSearch
                  class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--muted-foreground))]"
                  aria-hidden="true"
                ></svg>
                <label class="sr-only" for="pub-menu-search">Search menu</label>
                <input
                  id="pub-menu-search"
                  type="search"
                  class="ui-input !pl-9"
                  [ngModel]="searchQuery()"
                  (ngModelChange)="searchQuery.set($event)"
                  placeholder="Search dishes, drinks, or categories…"
                />
              </div>
            </search>

            <div class="flex gap-2 overflow-x-auto pb-1">
              @for (cat of categories(); track cat) {
                <button
                  type="button"
                  (click)="selectedCategory.set(cat)"
                  class="shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
                  [class]="
                    selectedCategory() === cat
                      ? 'border-transparent bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                      : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))]'
                  "
                >
                  {{ cat }}
                </button>
              }
            </div>

            @if (filteredMenu().length === 0) {
              <div
                class="ui-card p-8 text-center text-sm text-[hsl(var(--muted-foreground))]"
              >
                No available dishes match your search right now.
              </div>
            } @else {
              <div class="grid gap-3 sm:grid-cols-2">
                @for (item of filteredMenu(); track item.id) {
                  <article class="ui-card flex flex-col justify-between p-4">
                    <div class="flex items-start gap-3">
                      @if (item.imageUrl) {
                        <img
                          [src]="item.imageUrl"
                          [alt]="item.name"
                          class="h-16 w-16 shrink-0 rounded-xl object-cover"
                        />
                      }
                      <div class="min-w-0 flex-1">
                        <div class="font-semibold">{{ item.name }}</div>
                        <div
                          class="text-[11px] font-medium text-[hsl(var(--muted-foreground))]"
                        >
                          {{ item.category }}
                        </div>
                        @if (item.description) {
                          <p
                            class="mt-1 text-xs text-[hsl(var(--muted-foreground))]"
                          >
                            {{ item.description }}
                          </p>
                        }
                      </div>
                    </div>

                    <div class="mt-4 flex items-center justify-between gap-2">
                      <span class="text-sm font-bold">
                        {{ item.price | currency: 'KES ' : 'symbol' : '1.0-0' }}
                      </span>

                      @if (quantityFor(item.id) > 0) {
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            class="ui-btn-secondary !p-1.5"
                            [attr.aria-label]="'Remove one ' + item.name"
                            (click)="decrement(item.id)"
                          >
                            <svg lucideMinus class="h-3.5 w-3.5"></svg>
                          </button>
                          <span class="min-w-5 text-center text-sm font-bold">
                            {{ quantityFor(item.id) }}
                          </span>
                          <button
                            type="button"
                            class="ui-btn !p-1.5"
                            [attr.aria-label]="'Add one more ' + item.name"
                            (click)="addToCart(item)"
                          >
                            <svg lucidePlus class="h-3.5 w-3.5"></svg>
                          </button>
                        </div>
                      } @else {
                        <button
                          type="button"
                          class="ui-btn-secondary !px-3 !py-1.5 text-xs"
                          (click)="addToCart(item)"
                        >
                          <svg lucidePlus class="h-3.5 w-3.5"></svg>
                          <span>Add</span>
                        </button>
                      }
                    </div>
                  </article>
                }
              </div>
            }
          </section>

          <form
            class="ui-card h-fit space-y-4 p-4 lg:sticky lg:top-20"
            (ngSubmit)="submitOrder()"
            aria-labelledby="checkout-heading"
            novalidate
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2 text-sm font-semibold">
                <svg
                  lucideShoppingBag
                  class="h-4 w-4 text-[hsl(var(--primary))]"
                ></svg>
                <span id="checkout-heading">Your order</span>
              </div>
              <span class="ui-badge">{{ cartCount() }} item(s)</span>
            </div>

            @if (cart().length === 0) {
              <p class="text-xs text-[hsl(var(--muted-foreground))]">
                Select items from the menu to start your order.
              </p>
            } @else {
              <div class="space-y-2 border-b pb-3">
                @for (it of cart(); track it.menuItemId) {
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <div class="min-w-0 flex-1">
                      <span class="font-semibold">{{ it.quantity }}×</span>
                      {{ it.name }}
                    </div>
                    <span class="font-semibold">
                      {{
                        it.price * it.quantity
                          | currency: 'KES ' : 'symbol' : '1.0-0'
                      }}
                    </span>
                    <button
                      type="button"
                      class="text-red-600"
                      (click)="removeFromCart(it.menuItemId)"
                      [attr.aria-label]="'Remove ' + it.name"
                    >
                      ×
                    </button>
                  </div>
                }
                <div
                  class="flex items-center justify-between pt-2 text-sm font-bold"
                >
                  <span>Subtotal</span>
                  <span>
                    {{ cartTotal() | currency: 'KES ' : 'symbol' : '1.0-0' }}
                  </span>
                </div>
              </div>
            }

            <fieldset class="space-y-2">
              <legend class="ui-label">How would you like your order?</legend>
              <div class="grid grid-cols-3 gap-2">
                @for (opt of orderTypes; track opt.value) {
                  <label
                    class="flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors"
                    [class]="
                      orderType() === opt.value
                        ? 'border-transparent bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                        : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))]'
                    "
                  >
                    <input
                      type="radio"
                      name="orderType"
                      class="sr-only"
                      [value]="opt.value"
                      [checked]="orderType() === opt.value"
                      (change)="orderType.set(opt.value)"
                    />
                    <span>{{ opt.label }}</span>
                  </label>
                }
              </div>
            </fieldset>

            <div>
              <label class="ui-label" for="pub-name">
                Your name <span aria-hidden="true">*</span>
              </label>
              <input
                id="pub-name"
                name="customerName"
                class="ui-input"
                [(ngModel)]="customerName"
                autocomplete="name"
                required
                placeholder="Full name"
              />
            </div>

            <div>
              <label class="ui-label" for="pub-phone">
                Phone number <span aria-hidden="true">*</span>
              </label>
              <input
                id="pub-phone"
                name="customerPhone"
                type="tel"
                class="ui-input"
                [(ngModel)]="customerPhone"
                autocomplete="tel"
                required
                placeholder="07..."
              />
            </div>

            @if (orderType() === 'delivery') {
              <div>
                <label class="ui-label" for="pub-address">
                  Delivery address <span aria-hidden="true">*</span>
                </label>
                <textarea
                  id="pub-address"
                  name="deliveryAddress"
                  class="ui-input min-h-[72px]"
                  [(ngModel)]="deliveryAddress"
                  autocomplete="street-address"
                  required
                  placeholder="Estate, street, building, house/apartment…"
                ></textarea>
              </div>
              <div>
                <label class="ui-label" for="pub-del-notes">
                  Delivery instructions
                </label>
                <input
                  id="pub-del-notes"
                  name="deliveryNotes"
                  class="ui-input"
                  [(ngModel)]="deliveryNotes"
                  placeholder="Gate code, landmark, call on arrival"
                />
              </div>
            }

            @if (orderType() === 'dine-in') {
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="ui-label" for="pub-table">Table number</label>
                  <input
                    id="pub-table"
                    name="tableNumber"
                    class="ui-input"
                    [(ngModel)]="tableNumber"
                    placeholder="e.g. T4"
                  />
                </div>
                <div>
                  <label class="ui-label" for="pub-party">Party size</label>
                  <input
                    id="pub-party"
                    name="partySize"
                    type="number"
                    min="1"
                    class="ui-input"
                    [(ngModel)]="partySize"
                  />
                </div>
              </div>
            }

            <div>
              <label class="ui-label" for="pub-notes">Order notes</label>
              <input
                id="pub-notes"
                name="notes"
                class="ui-input"
                [(ngModel)]="notes"
                placeholder="Allergies or special requests"
              />
            </div>

            @if (error()) {
              <div
                role="alert"
                class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {{ error() }}
              </div>
            }

            <button
              type="submit"
              class="ui-btn w-full"
              [disabled]="submitting()"
            >
              @if (submitting()) {
                <span>Placing order…</span>
              } @else {
                <span>
                  Place order
                  @if (cartTotal() > 0) {
                    · {{ cartTotal() | currency: 'KES ' : 'symbol' : '1.0-0' }}
                  }
                </span>
              }
            </button>
          </form>
        </div>
      }
    </div>
  `,
})
export class PublicOrderComponent implements OnDestroy {
  readonly data = inject(DataService);
  readonly theme = inject(ThemeService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);

  readonly brand = toSignal(this.theme.settings$, {
    initialValue: this.theme.current,
  });
  readonly availableMenu = toSignal(this.data.availableMenu$, {
    initialValue: this.data.availableMenu,
  });

  readonly orderTypes: { value: OrderType; label: string }[] = [
    { value: 'delivery', label: 'Delivery' },
    { value: 'pickup', label: 'Pickup' },
    { value: 'dine-in', label: 'Dine-in' },
  ];

  readonly searchQuery = signal('');
  readonly selectedCategory = signal('All');
  readonly cart = signal<OrderItem[]>([]);
  readonly orderType = signal<OrderType>('delivery');
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly confirmedCode = signal<string | null>(null);
  readonly confirmedTotal = signal(0);
  readonly copied = signal(false);
  readonly recentOrders = signal(this.data.getRecentPublicTrackingCodes());

  customerName = '';
  customerPhone = '';
  deliveryAddress = '';
  deliveryNotes = '';
  tableNumber = '';
  partySize = 1;
  notes = '';

  readonly categories = computed(() => {
    const unique = Array.from(
      new Set(
        this.availableMenu()
          .map((m) => m.category)
          .filter(Boolean)
      )
    );
    return ['All', ...unique];
  });

  readonly filteredMenu = computed(() => {
    const cat = this.selectedCategory();
    const q = this.searchQuery().trim().toLowerCase();
    return this.availableMenu().filter((item) => {
      if (cat !== 'All' && item.category !== cat) return false;
      if (!q) return true;
      return `${item.name} ${item.description} ${item.category}`
        .toLowerCase()
        .includes(q);
    });
  });

  readonly cartCount = computed(() =>
    this.cart().reduce((sum, i) => sum + i.quantity, 0)
  );
  readonly cartTotal = computed(() =>
    this.cart().reduce((sum, i) => sum + i.price * i.quantity, 0)
  );

  constructor() {
    void this.data.refreshAll();
  }

  ngOnDestroy() {
    this.data.ngOnDestroy();
  }

  quantityFor(menuItemId: string): number {
    return (
      this.cart().find((item) => item.menuItemId === menuItemId)?.quantity ?? 0
    );
  }

  addToCart(item: MenuItem) {
    this.error.set('');
    this.cart.update((items) => {
      const existing = items.find((i) => i.menuItemId === item.id);
      if (existing) {
        return items.map((i) =>
          i.menuItemId === item.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...items,
        {
          menuItemId: item.id,
          name: item.name,
          price: item.price,
          quantity: 1,
          chefName: item.chefName,
        },
      ];
    });
  }

  decrement(menuItemId: string) {
    this.cart.update((items) =>
      items
        .map((i) =>
          i.menuItemId === menuItemId ? { ...i, quantity: i.quantity - 1 } : i
        )
        .filter((i) => i.quantity > 0)
    );
  }

  removeFromCart(menuItemId: string) {
    this.cart.update((items) =>
      items.filter((i) => i.menuItemId !== menuItemId)
    );
  }

  async submitOrder() {
    this.error.set('');
    if (this.cart().length === 0) {
      this.error.set('Please add at least one menu item.');
      return;
    }
    if (!this.customerName.trim()) {
      this.error.set('Your name is required.');
      return;
    }
    if (!this.customerPhone.trim()) {
      this.error.set('Your phone number is required.');
      return;
    }
    if (this.orderType() === 'delivery' && !this.deliveryAddress.trim()) {
      this.error.set('Delivery address is required for delivery orders.');
      return;
    }

    this.submitting.set(true);
    const totalSnapshot = this.cartTotal();
    try {
      const result = await this.data.placePublicOrder({
        orderType: this.orderType(),
        tableNumber: this.tableNumber.trim(),
        customerName: this.customerName.trim(),
        customerPhone: this.customerPhone.trim(),
        partySize: Math.max(1, Number(this.partySize) || 1),
        deliveryAddress: this.deliveryAddress.trim(),
        deliveryNotes: this.deliveryNotes.trim(),
        notes: this.notes.trim(),
        items: this.cart(),
      });
      this.confirmedCode.set(result.trackingCode);
      this.confirmedTotal.set(totalSnapshot);
      this.recentOrders.set(this.data.getRecentPublicTrackingCodes());
      this.cart.set([]);
      this.notify.success(
        `Order placed! Tracking code: ${result.trackingCode}`
      );
    } catch (e: unknown) {
      this.error.set(
        e instanceof Error ? e.message : 'Could not place your order.'
      );
    } finally {
      this.submitting.set(false);
    }
  }

  async copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      /* ignore */
    }
  }

  startNewOrder() {
    this.confirmedCode.set(null);
    this.confirmedTotal.set(0);
    this.notes = '';
    this.error.set('');
    void this.router.navigateByUrl('/order');
  }
}
