import { CurrencyPipe, DatePipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  LucideCheck,
  LucideChevronDown,
  LucideChevronUp,
  LucideCopy,
  LucideMapPin,
  LucidePhone,
  LucideSearch,
  LucideStar,
  LucideTruck,
} from '@lucide/angular';

import type {
  Delivery,
  DeliveryStatus,
  Feedback,
  Order,
} from '../../../common';
import { AuthService, DataService, NotifyService } from '../../services';
import { PaginationComponent } from '../../ui/pagination.component';
import { SearchSelectComponent } from '../../ui/search-select.component';

interface DeliveryUpdateDraft {
  riderName: string;
  riderPhone: string;
  currentLocation: string;
  etaMinutes: string;
  note: string;
}

interface DeliveryFeedbackDraft {
  foodRating: number;
  serviceRating: number;
  deliveryRating: number;
  comment: string;
}

@Component({
  selector: 'mathe-deliveries',
  standalone: true,
  imports: [
    FormsModule,
    CurrencyPipe,
    DatePipe,
    PaginationComponent,
    SearchSelectComponent,
    LucideCheck,
    LucideChevronDown,
    LucideChevronUp,
    LucideCopy,
    LucideMapPin,
    LucidePhone,
    LucideSearch,
    LucideStar,
    LucideTruck,
  ],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
        >
          Logistics
        </p>
        <h1 class="ui-page-title mt-1 text-2xl font-bold">Deliveries</h1>
        <p class="ui-page-subtitle mt-1 text-sm">
          Dispatch orders, track riders live, and match customer feedback to
          every delivery.
        </p>
      </div>

      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Awaiting dispatch
          </div>
          <div class="mt-2 text-2xl font-bold">{{ pendingCount() }}</div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            On the way
          </div>
          <div class="mt-2 text-2xl font-bold">{{ activeTransitCount() }}</div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Delivered
          </div>
          <div class="mt-2 text-2xl font-bold">{{ deliveredCount() }}</div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Matched feedback
          </div>
          <div class="mt-2 text-2xl font-bold">
            {{ isOwner() ? matchedFeedbackCount() : 'Owner only' }}
          </div>
        </div>
      </div>

      <form
        class="ui-card space-y-4 p-4"
        (ngSubmit)="createDelivery()"
        aria-labelledby="create-delivery-heading"
        novalidate
      >
        <div class="flex items-center gap-2 text-sm font-semibold">
          <svg lucideTruck class="h-4 w-4 text-[hsl(var(--primary))]"></svg>
          <span id="create-delivery-heading">Create / dispatch delivery</span>
        </div>

        <div>
          <label class="ui-label" for="del-order">Order</label>
          <mathe-search-select
            inputId="del-order"
            [options]="eligibleOrderOptions()"
            [ngModel]="selectedOrderId"
            name="orderId"
            (ngModelChange)="onOrderSelected($event)"
            placeholder="Select order to deliver"
            searchPlaceholder="Search orders by code, table, or customer…"
          />
          @if (eligibleOrderOptions().length === 0) {
            <p class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
              All active orders already have deliveries assigned.
            </p>
          }
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label class="ui-label" for="del-customer">Customer name</label>
            <input
              id="del-customer"
              name="customerName"
              class="ui-input"
              [(ngModel)]="form.customerName"
              autocomplete="name"
              placeholder="Recipient name"
            />
          </div>
          <div>
            <label class="ui-label" for="del-phone">Customer phone</label>
            <input
              id="del-phone"
              name="customerPhone"
              type="tel"
              class="ui-input"
              [(ngModel)]="form.customerPhone"
              autocomplete="tel"
              placeholder="07..."
            />
          </div>
        </div>

        <div>
          <label class="ui-label" for="del-address">
            Delivery address <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="del-address"
            name="deliveryAddress"
            class="ui-input min-h-[72px]"
            [(ngModel)]="form.deliveryAddress"
            autocomplete="street-address"
            required
            placeholder="Estate, street, building, floor, apartment..."
          ></textarea>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label class="ui-label" for="del-rider">Rider name</label>
            <input
              id="del-rider"
              name="riderName"
              class="ui-input"
              [(ngModel)]="form.riderName"
              placeholder="Optional — assign now or later"
            />
          </div>
          <div>
            <label class="ui-label" for="del-rider-phone">Rider phone</label>
            <input
              id="del-rider-phone"
              name="riderPhone"
              type="tel"
              class="ui-input"
              [(ngModel)]="form.riderPhone"
              placeholder="07..."
            />
          </div>
          <div>
            <label class="ui-label" for="del-fee">Delivery fee (KES)</label>
            <input
              id="del-fee"
              name="deliveryFee"
              type="number"
              min="0"
              class="ui-input"
              [(ngModel)]="form.deliveryFee"
            />
          </div>
          <div>
            <label class="ui-label" for="del-eta">ETA (minutes)</label>
            <input
              id="del-eta"
              name="etaMinutes"
              type="number"
              min="1"
              class="ui-input"
              [(ngModel)]="form.etaMinutes"
              placeholder="e.g. 30"
            />
          </div>
        </div>

        <div>
          <label class="ui-label" for="del-notes">Delivery instructions</label>
          <input
            id="del-notes"
            name="deliveryNotes"
            class="ui-input"
            [(ngModel)]="form.deliveryNotes"
            placeholder="Gate code, landmark, call on arrival..."
          />
        </div>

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
          type="submit"
          [disabled]="saving() || !selectedOrderId"
        >
          {{ saving() ? 'Saving delivery…' : 'Create delivery' }}
        </button>
      </form>

      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="ui-section-title text-sm font-semibold">
            Active &amp; recent deliveries
          </h2>
          <span class="ui-badge">{{ filteredDeliveries().length }}</span>
        </div>

        <search class="block">
          <div class="relative">
            <svg
              lucideSearch
              class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--muted-foreground))]"
              aria-hidden="true"
            ></svg>
            <label class="sr-only" for="del-search">Search deliveries</label>
            <input
              id="del-search"
              type="search"
              class="ui-input !pl-9"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event); page.set(1)"
              placeholder="Search tracking code, customer, rider, or address…"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
            />
          </div>
        </search>

        <div class="flex gap-2 overflow-x-auto pb-1">
          @for (tab of statusTabs; track tab.value) {
            <button
              type="button"
              (click)="statusFilter.set(tab.value); page.set(1)"
              class="shrink-0 rounded-full border px-3 py-2 text-xs font-semibold transition-colors"
              [class]="
                statusFilter() === tab.value
                  ? 'border-transparent bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                  : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))]'
              "
            >
              {{ tab.label }} ({{ countByStatus(tab.value) }})
            </button>
          }
        </div>

        @if (filteredDeliveries().length === 0) {
          <div
            class="ui-card p-6 text-center text-sm text-[hsl(var(--muted-foreground))]"
          >
            No deliveries match the current filter.
          </div>
        } @else {
          @for (d of pagedDeliveries(); track d.id) {
            <article class="ui-card space-y-3 p-4">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-semibold">{{
                      d.trackingCode || '#' + d.orderId.slice(-6)
                    }}</span>
                    <span class="text-xs text-[hsl(var(--muted-foreground))]">
                      Order #{{ d.orderId.slice(-6) }}
                    </span>
                  </div>
                  <div class="mt-1 text-sm font-medium">
                    {{ d.customerName || 'Customer' }}
                    @if (d.customerPhone) {
                      <a
                        [href]="'tel:' + d.customerPhone"
                        class="ml-1 inline-flex items-center gap-1 text-xs font-normal text-[hsl(var(--primary))] underline"
                      >
                        <svg lucidePhone class="h-3 w-3"></svg>
                        {{ d.customerPhone }}
                      </a>
                    }
                  </div>
                  <div
                    class="mt-1 flex items-start gap-1.5 text-xs text-[hsl(var(--muted-foreground))]"
                  >
                    <svg lucideMapPin class="mt-0.5 h-3.5 w-3.5 shrink-0"></svg>
                    <span>{{ d.deliveryAddress }}</span>
                  </div>
                  @if (d.deliveryNotes) {
                    <div
                      class="mt-1 text-xs text-[hsl(var(--muted-foreground))]"
                    >
                      Note: {{ d.deliveryNotes }}
                    </div>
                  }
                </div>
                <div class="text-right">
                  <span class="ui-badge" [class]="d.status">
                    {{ statusLabel(d.status) }}
                  </span>
                  <div class="mt-1 text-xs font-semibold">
                    Fee:
                    {{ d.deliveryFee | currency: 'KES ' : 'symbol' : '1.0-0' }}
                  </div>
                  <div
                    class="mt-0.5 text-[11px] text-[hsl(var(--muted-foreground))]"
                  >
                    ETA:
                    {{
                      d.etaMinutes !== null && d.etaMinutes > 0
                        ? d.etaMinutes + ' min'
                        : 'not set'
                    }}
                  </div>
                </div>
              </div>

              <div
                class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[hsl(var(--muted))] px-3 py-2 text-xs"
              >
                <div>
                  <span class="text-[hsl(var(--muted-foreground))]"
                    >Rider:</span
                  >
                  <strong class="ml-1">{{
                    d.riderName || 'Unassigned'
                  }}</strong>
                  @if (d.riderPhone) {
                    <span class="ml-1 text-[hsl(var(--muted-foreground))]"
                      >({{ d.riderPhone }})</span
                    >
                  }
                </div>
                @if (d.currentLocation) {
                  <div class="text-[hsl(var(--muted-foreground))]">
                    Location: <strong>{{ d.currentLocation }}</strong>
                  </div>
                }
              </div>

              <div class="flex flex-wrap gap-2">
                @if (d.status === 'pending') {
                  <button
                    class="ui-btn !px-3 !py-2 text-xs"
                    type="button"
                    (click)="advanceStatus(d, 'assigned')"
                  >
                    Assign rider
                  </button>
                }
                @if (d.status === 'assigned') {
                  <button
                    class="ui-btn !px-3 !py-2 text-xs"
                    type="button"
                    (click)="advanceStatus(d, 'picked_up')"
                  >
                    Mark picked up
                  </button>
                }
                @if (d.status === 'picked_up') {
                  <button
                    class="ui-btn !px-3 !py-2 text-xs"
                    type="button"
                    (click)="advanceStatus(d, 'in_transit')"
                  >
                    Mark in transit
                  </button>
                }
                @if (
                  d.status === 'assigned' ||
                  d.status === 'picked_up' ||
                  d.status === 'in_transit'
                ) {
                  <button
                    class="ui-btn !px-3 !py-2 text-xs"
                    style="background:hsl(var(--accent));color:hsl(var(--accent-foreground))"
                    type="button"
                    (click)="advanceStatus(d, 'delivered')"
                  >
                    Mark delivered
                  </button>
                  <button
                    class="ui-btn-danger !px-3 !py-2 text-xs"
                    type="button"
                    (click)="advanceStatus(d, 'failed')"
                  >
                    Mark failed
                  </button>
                }
                <button
                  class="ui-btn-secondary !px-3 !py-2 text-xs"
                  type="button"
                  (click)="copyTrackingLink(d)"
                >
                  @if (copiedId() === d.id) {
                    <svg lucideCheck class="h-3.5 w-3.5"></svg>
                    <span>Copied link</span>
                  } @else {
                    <svg lucideCopy class="h-3.5 w-3.5"></svg>
                    <span>Copy track link</span>
                  }
                </button>
                <button
                  class="ui-btn-ghost !px-3 !py-2 text-xs"
                  type="button"
                  (click)="toggleDetails(d)"
                  [attr.aria-expanded]="expandedId() === d.id"
                >
                  @if (expandedId() === d.id) {
                    <svg lucideChevronUp class="h-3.5 w-3.5"></svg>
                  } @else {
                    <svg lucideChevronDown class="h-3.5 w-3.5"></svg>
                  }
                  <span>Tracking updates</span>
                </button>
              </div>

              @if (expandedId() === d.id) {
                <div class="space-y-3 border-t pt-3">
                  @if (draftFor(d); as draft) {
                    <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label class="ui-label" [attr.for]="'rider-' + d.id"
                          >Rider name</label
                        >
                        <input
                          [attr.id]="'rider-' + d.id"
                          class="ui-input !py-2"
                          [(ngModel)]="draft.riderName"
                          placeholder="Rider name"
                        />
                      </div>
                      <div>
                        <label class="ui-label" [attr.for]="'rphone-' + d.id"
                          >Rider phone</label
                        >
                        <input
                          [attr.id]="'rphone-' + d.id"
                          class="ui-input !py-2"
                          type="tel"
                          [(ngModel)]="draft.riderPhone"
                          placeholder="07..."
                        />
                      </div>
                      <div>
                        <label class="ui-label" [attr.for]="'loc-' + d.id"
                          >Current location</label
                        >
                        <input
                          [attr.id]="'loc-' + d.id"
                          class="ui-input !py-2"
                          [(ngModel)]="draft.currentLocation"
                          placeholder="e.g. Passing Moi Avenue"
                        />
                      </div>
                      <div>
                        <label class="ui-label" [attr.for]="'deta-' + d.id"
                          >ETA (min)</label
                        >
                        <input
                          [attr.id]="'deta-' + d.id"
                          class="ui-input !py-2"
                          type="number"
                          min="1"
                          [(ngModel)]="draft.etaMinutes"
                          placeholder="e.g. 15"
                        />
                      </div>
                    </div>
                    <div>
                      <label class="ui-label" [attr.for]="'note-' + d.id"
                        >Checkpoint note</label
                      >
                      <input
                        [attr.id]="'note-' + d.id"
                        class="ui-input !py-2"
                        [(ngModel)]="draft.note"
                        placeholder="Add tracking update for the customer…"
                      />
                    </div>
                    <button
                      type="button"
                      class="ui-btn-secondary !px-3 !py-2 text-xs"
                      (click)="saveTrackingUpdate(d)"
                    >
                      Save tracking update
                    </button>
                  }

                  <div class="space-y-2 pt-2">
                    <div class="text-xs font-semibold">Tracking timeline</div>
                    @if (d.trackingHistory.length === 0) {
                      <p class="text-xs text-[hsl(var(--muted-foreground))]">
                        No tracking events recorded yet.
                      </p>
                    } @else {
                      <ol class="space-y-2 border-l-2 pl-3">
                        @for (
                          ev of d.trackingHistory;
                          track ev.timestamp + '-' + ev.status
                        ) {
                          <li class="text-xs">
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="font-semibold capitalize">{{
                                statusLabel(ev.status)
                              }}</span>
                              <span
                                class="text-[hsl(var(--muted-foreground))]"
                                >{{ ev.timestamp | date: 'short' }}</span
                              >
                              @if (ev.location) {
                                <span
                                  class="text-[hsl(var(--muted-foreground))]"
                                  >· {{ ev.location }}</span
                                >
                              }
                            </div>
                            <div class="text-[hsl(var(--muted-foreground))]">
                              {{ ev.note }}
                            </div>
                          </li>
                        }
                      </ol>
                    }
                  </div>
                </div>
              }

              @if (matchedFeedback(d.id); as fb) {
                <div
                  class="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 dark:border-emerald-700/40 dark:bg-emerald-900/20 dark:text-emerald-100"
                >
                  <div
                    class="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span class="inline-flex items-center gap-1 font-semibold">
                      <svg lucideStar class="h-3.5 w-3.5"></svg>
                      Matched feedback
                    </span>
                    <span>{{ fb.createdAt | date: 'short' }}</span>
                  </div>
                  <div class="mt-1">
                    Food {{ fb.foodRating }}/5 · Service
                    {{ fb.serviceRating }}/5 · Delivery
                    {{ fb.deliveryRating ?? '-' }}/5
                    @if (fb.riderName) {
                      <span> · Rider: {{ fb.riderName }}</span>
                    }
                  </div>
                  @if (fb.comment) {
                    <div class="mt-1 italic">"{{ fb.comment }}"</div>
                  }
                </div>
              } @else if (d.status === 'delivered') {
                <div class="border-t pt-3">
                  @if (feedbackOpenId() === d.id) {
                    @if (feedbackDraftFor(d.id); as fbDraft) {
                      <form
                        class="space-y-3"
                        (ngSubmit)="submitDeliveryFeedback(d)"
                      >
                        <div class="text-xs font-semibold">
                          Collect delivery feedback ({{ d.trackingCode }})
                        </div>
                        <div class="grid grid-cols-3 gap-2">
                          <div>
                            <label
                              class="ui-label"
                              [attr.for]="'fb-food-' + d.id"
                              >Food</label
                            >
                            <select
                              [attr.id]="'fb-food-' + d.id"
                              name="foodRating"
                              class="ui-input !py-2"
                              [(ngModel)]="fbDraft.foodRating"
                            >
                              @for (r of ratings; track r) {
                                <option [ngValue]="r">{{ r }}/5</option>
                              }
                            </select>
                          </div>
                          <div>
                            <label
                              class="ui-label"
                              [attr.for]="'fb-svc-' + d.id"
                              >Service</label
                            >
                            <select
                              [attr.id]="'fb-svc-' + d.id"
                              name="serviceRating"
                              class="ui-input !py-2"
                              [(ngModel)]="fbDraft.serviceRating"
                            >
                              @for (r of ratings; track r) {
                                <option [ngValue]="r">{{ r }}/5</option>
                              }
                            </select>
                          </div>
                          <div>
                            <label
                              class="ui-label"
                              [attr.for]="'fb-del-' + d.id"
                              >Delivery</label
                            >
                            <select
                              [attr.id]="'fb-del-' + d.id"
                              name="deliveryRating"
                              class="ui-input !py-2"
                              [(ngModel)]="fbDraft.deliveryRating"
                            >
                              @for (r of ratings; track r) {
                                <option [ngValue]="r">{{ r }}/5</option>
                              }
                            </select>
                          </div>
                        </div>
                        <div>
                          <label class="ui-label" [attr.for]="'fb-cmt-' + d.id"
                            >Customer comment</label
                          >
                          <textarea
                            [attr.id]="'fb-cmt-' + d.id"
                            name="comment"
                            class="ui-input min-h-[64px]"
                            [(ngModel)]="fbDraft.comment"
                            placeholder="How was the delivery experience?"
                          ></textarea>
                        </div>
                        <div class="flex gap-2">
                          <button
                            type="submit"
                            class="ui-btn !px-3 !py-2 text-xs"
                          >
                            Save matched feedback
                          </button>
                          <button
                            type="button"
                            class="ui-btn-secondary !px-3 !py-2 text-xs"
                            (click)="feedbackOpenId.set(null)"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    }
                  } @else {
                    <button
                      type="button"
                      class="ui-btn-secondary !px-3 !py-2 text-xs"
                      (click)="openFeedbackForm(d.id)"
                    >
                      <svg lucideStar class="h-3.5 w-3.5"></svg>
                      <span>Collect feedback for this delivery</span>
                    </button>
                  }
                </div>
              }
            </article>
          }

          <mathe-pagination
            [page]="page()"
            [total]="filteredDeliveries().length"
            [pageSize]="pageSize"
            (pageChange)="page.set($event)"
          />
        }
      </div>
    </div>
  `,
})
export class DeliveriesComponent implements OnDestroy {
  readonly data = inject(DataService);
  readonly auth = inject(AuthService);
  private readonly notify = inject(NotifyService);

  readonly orders = toSignal(this.data.orders$, {
    initialValue: this.data.orders,
  });
  readonly deliveries = toSignal(this.data.deliveries$, {
    initialValue: this.data.deliveries,
  });
  readonly feedbackList = toSignal(this.data.feedback$, {
    initialValue: this.data.feedback,
  });
  readonly isOwner = toSignal(this.auth.isOwner$, {
    initialValue: this.auth.isOwner,
  });

  readonly statusTabs: { value: DeliveryStatus | 'all'; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'assigned', label: 'Assigned' },
    { value: 'picked_up', label: 'Picked up' },
    { value: 'in_transit', label: 'In transit' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'failed', label: 'Failed' },
  ];
  readonly ratings = [5, 4, 3, 2, 1];

  selectedOrderId = '';
  form = {
    customerName: '',
    customerPhone: '',
    deliveryAddress: '',
    deliveryNotes: '',
    riderName: '',
    riderPhone: '',
    deliveryFee: 0,
    etaMinutes: '' as string | number,
  };

  readonly error = signal('');
  readonly saving = signal(false);
  readonly statusFilter = signal<DeliveryStatus | 'all'>('all');
  readonly searchQuery = signal('');
  readonly page = signal(1);
  readonly pageSize = 6;
  readonly expandedId = signal<string | null>(null);
  readonly feedbackOpenId = signal<string | null>(null);
  readonly copiedId = signal<string | null>(null);

  private readonly drafts: Record<string, DeliveryUpdateDraft> = {};
  private readonly feedbackDrafts: Record<string, DeliveryFeedbackDraft> = {};

  readonly pendingCount = computed(
    () => this.deliveries().filter((d) => d.status === 'pending').length
  );
  readonly activeTransitCount = computed(
    () =>
      this.deliveries().filter((d) =>
        ['assigned', 'picked_up', 'in_transit'].includes(d.status)
      ).length
  );
  readonly deliveredCount = computed(
    () => this.deliveries().filter((d) => d.status === 'delivered').length
  );
  readonly matchedFeedbackCount = computed(
    () => this.feedbackList().filter((f) => Boolean(f.deliveryId)).length
  );

  readonly eligibleOrders = computed(() => {
    const existingOrderIds = new Set(this.deliveries().map((d) => d.orderId));
    return this.orders().filter(
      (o) => o.status !== 'cancelled' && !existingOrderIds.has(o.id)
    );
  });

  readonly eligibleOrderOptions = computed(() =>
    this.eligibleOrders().map((o) => ({
      value: o.id,
      label: `${o.trackingCode || '#' + o.id.slice(-6)} · ${o.customerName || 'Walk-in'}`,
      hint: `${o.orderType || 'dine-in'} · Table ${o.tableNumber}`,
    }))
  );

  readonly filteredDeliveries = computed(() => {
    const filter = this.statusFilter();
    const query = this.searchQuery().trim().toLowerCase();
    return this.deliveries().filter((d) => {
      if (filter !== 'all' && d.status !== filter) return false;
      if (!query) return true;
      const haystack =
        `${d.trackingCode} ${d.orderId} ${d.customerName} ${d.customerPhone} ${d.riderName} ${d.deliveryAddress}`.toLowerCase();
      return haystack.includes(query);
    });
  });

  readonly pagedDeliveries = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredDeliveries().slice(start, start + this.pageSize);
  });

  ngOnDestroy() {
    this.data.ngOnDestroy();
    this.auth.ngOnDestroy();
  }

  onOrderSelected(orderId: string) {
    this.selectedOrderId = orderId;
    this.error.set('');
    const order = this.orders().find((o) => o.id === orderId);
    if (!order) return;
    this.form.customerName = order.customerName || '';
    this.form.customerPhone = order.customerPhone || '';
    this.form.deliveryAddress = order.deliveryAddress || '';
    this.form.deliveryNotes = order.deliveryNotes || order.notes || '';
    this.form.etaMinutes = order.etaMinutes ?? '';
  }

  async createDelivery() {
    this.error.set('');
    const order = this.orders().find((o) => o.id === this.selectedOrderId);
    if (!order) {
      this.error.set('Select an order to create a delivery.');
      return;
    }
    if (!this.form.deliveryAddress.trim()) {
      this.error.set('Delivery address is required.');
      return;
    }

    this.saving.set(true);
    try {
      const etaNum = Number(this.form.etaMinutes);
      await this.data.createDelivery({
        order,
        deliveryAddress: this.form.deliveryAddress.trim(),
        deliveryNotes: this.form.deliveryNotes.trim(),
        customerName: this.form.customerName.trim(),
        customerPhone: this.form.customerPhone.trim(),
        riderName: this.form.riderName.trim(),
        riderPhone: this.form.riderPhone.trim(),
        deliveryFee: Math.max(0, Number(this.form.deliveryFee) || 0),
        etaMinutes: Number.isFinite(etaNum) && etaNum > 0 ? etaNum : null,
      });
      this.notify.success('Delivery created.');
      this.selectedOrderId = '';
      this.form = {
        customerName: '',
        customerPhone: '',
        deliveryAddress: '',
        deliveryNotes: '',
        riderName: '',
        riderPhone: '',
        deliveryFee: 0,
        etaMinutes: '',
      };
    } catch (e: unknown) {
      this.error.set(
        e instanceof Error ? e.message : 'Could not create delivery.'
      );
    } finally {
      this.saving.set(false);
    }
  }

  countByStatus(status: DeliveryStatus | 'all'): number {
    return status === 'all'
      ? this.deliveries().length
      : this.deliveries().filter((d) => d.status === status).length;
  }

  statusLabel(status: DeliveryStatus): string {
    return status.replace(/_/g, ' ');
  }

  toggleDetails(delivery: Delivery) {
    if (this.expandedId() === delivery.id) {
      this.expandedId.set(null);
      return;
    }
    this.drafts[delivery.id] = {
      riderName: delivery.riderName,
      riderPhone: delivery.riderPhone,
      currentLocation: delivery.currentLocation,
      etaMinutes: delivery.etaMinutes ? String(delivery.etaMinutes) : '',
      note: '',
    };
    this.expandedId.set(delivery.id);
  }

  draftFor(delivery: Delivery): DeliveryUpdateDraft {
    if (!this.drafts[delivery.id]) {
      this.drafts[delivery.id] = {
        riderName: delivery.riderName,
        riderPhone: delivery.riderPhone,
        currentLocation: delivery.currentLocation,
        etaMinutes: delivery.etaMinutes ? String(delivery.etaMinutes) : '',
        note: '',
      };
    }
    return this.drafts[delivery.id];
  }

  async advanceStatus(delivery: Delivery, status: DeliveryStatus) {
    const draft = this.drafts[delivery.id];
    const etaNum = draft?.etaMinutes ? Number(draft.etaMinutes) : NaN;
    await this.data.updateDelivery(delivery.id, {
      status,
      ...(draft?.riderName !== undefined ? { riderName: draft.riderName } : {}),
      ...(draft?.riderPhone !== undefined
        ? { riderPhone: draft.riderPhone }
        : {}),
      ...(draft?.currentLocation !== undefined
        ? { currentLocation: draft.currentLocation }
        : {}),
      ...(Number.isFinite(etaNum) && etaNum > 0 ? { etaMinutes: etaNum } : {}),
      ...(draft?.note ? { note: draft.note } : {}),
    });
    if (draft) draft.note = '';
    this.notify.info(`Delivery marked as ${this.statusLabel(status)}.`);
  }

  async saveTrackingUpdate(delivery: Delivery) {
    const draft = this.draftFor(delivery);
    const etaNum = Number(draft.etaMinutes);
    await this.data.updateDelivery(delivery.id, {
      riderName: draft.riderName,
      riderPhone: draft.riderPhone,
      currentLocation: draft.currentLocation,
      etaMinutes: Number.isFinite(etaNum) && etaNum > 0 ? etaNum : null,
      note: draft.note,
    });
    draft.note = '';
    this.notify.success('Tracking updated.');
  }

  async copyTrackingLink(delivery: Delivery) {
    const code = delivery.trackingCode || delivery.orderId;
    const url = `${location.origin}/track/${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      this.copiedId.set(delivery.id);
      this.notify.success('Tracking link copied.');
      setTimeout(() => {
        if (this.copiedId() === delivery.id) this.copiedId.set(null);
      }, 1800);
    } catch {
      this.notify.info(url);
    }
  }

  matchedFeedback(deliveryId: string): Feedback | undefined {
    if (!this.isOwner()) return undefined;
    return this.data.feedbackForDelivery(deliveryId);
  }

  openFeedbackForm(deliveryId: string) {
    this.feedbackDrafts[deliveryId] = {
      foodRating: 5,
      serviceRating: 5,
      deliveryRating: 5,
      comment: '',
    };
    this.feedbackOpenId.set(deliveryId);
  }

  feedbackDraftFor(deliveryId: string): DeliveryFeedbackDraft {
    if (!this.feedbackDrafts[deliveryId]) {
      this.feedbackDrafts[deliveryId] = {
        foodRating: 5,
        serviceRating: 5,
        deliveryRating: 5,
        comment: '',
      };
    }
    return this.feedbackDrafts[deliveryId];
  }

  async submitDeliveryFeedback(delivery: Delivery) {
    const draft = this.feedbackDraftFor(delivery.id);
    const order: Order | undefined = this.data.getOrder(delivery.orderId);
    try {
      await this.data.addFeedback({
        orderId: delivery.orderId,
        deliveryId: delivery.id,
        foodRating: Number(draft.foodRating),
        serviceRating: Number(draft.serviceRating),
        deliveryRating: Number(draft.deliveryRating),
        chefName: order?.chefName ?? '',
        waiterName: order?.waiterName ?? '',
        riderName: delivery.riderName,
        comment: draft.comment.trim(),
        source: 'staff',
      });
      this.notify.success('Feedback matched to delivery.');
      this.feedbackOpenId.set(null);
    } catch (e: unknown) {
      this.notify.error(
        e instanceof Error ? e.message : 'Could not save delivery feedback.'
      );
    }
  }
}
