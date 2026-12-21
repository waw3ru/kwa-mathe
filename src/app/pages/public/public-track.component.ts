import { CurrencyPipe, DatePipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideAlertCircle,
  LucideCheckCircle2,
  LucideClock,
  LucideMapPin,
  LucidePhone,
  LucideRefreshCw,
  LucideSearch,
  LucideStar,
  LucideTruck,
  LucideXCircle,
} from '@lucide/angular';

import type { PublicOrderTrace } from '../../../common';
import { DataService, NotifyService } from '../../services';

interface ProgressStep {
  key: string;
  label: string;
  state: 'done' | 'current' | 'upcoming';
}

@Component({
  selector: 'mathe-public-track',
  standalone: true,
  imports: [
    FormsModule,
    CurrencyPipe,
    DatePipe,
    RouterLink,
    LucideAlertCircle,
    LucideCheckCircle2,
    LucideClock,
    LucideMapPin,
    LucidePhone,
    LucideRefreshCw,
    LucideSearch,
    LucideStar,
    LucideTruck,
    LucideXCircle,
  ],
  template: `
    <div class="mx-auto max-w-3xl space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p
            class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
          >
            Live status
          </p>
          <h1 class="ui-page-title mt-1 text-3xl font-bold">
            Track your order
          </h1>
          <p class="ui-page-subtitle mt-1 text-sm">
            Enter your tracking code to follow preparation, delivery progress,
            and leave feedback.
          </p>
        </div>
        <a routerLink="/order" class="ui-btn-secondary !px-3 !py-2 text-xs">
          Place new order
        </a>
      </div>

      <search class="ui-card block p-4">
        <form
          class="flex flex-wrap gap-2"
          (ngSubmit)="lookup()"
          aria-label="Track order by code"
        >
          <div class="relative min-w-[12rem] flex-1">
            <svg
              lucideSearch
              class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--muted-foreground))]"
              aria-hidden="true"
            ></svg>
            <label class="sr-only" for="track-code">Tracking code</label>
            <input
              id="track-code"
              name="trackingCode"
              class="ui-input !pl-9 uppercase tracking-wider"
              [(ngModel)]="trackingCode"
              placeholder="e.g. KM-8F2K9P"
              autocorrect="off"
              autocapitalize="characters"
              spellcheck="false"
              enterkeyhint="search"
            />
          </div>
          <button type="submit" class="ui-btn" [disabled]="loading()">
            {{ loading() ? 'Checking…' : 'Track' }}
          </button>
          @if (trace()) {
            <button
              type="button"
              class="ui-btn-secondary !px-3"
              (click)="lookup()"
              [disabled]="loading()"
              aria-label="Refresh tracking status"
            >
              <svg lucideRefreshCw class="h-4 w-4"></svg>
            </button>
          }
        </form>

        @if (recentOrders().length > 0) {
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <span class="text-xs text-[hsl(var(--muted-foreground))]">
              Recent:
            </span>
            @for (ref of recentOrders(); track ref.trackingCode) {
              <button
                type="button"
                class="rounded-full border bg-[hsl(var(--muted))] px-2.5 py-1 text-xs font-semibold hover:bg-[hsl(var(--secondary))]"
                (click)="selectRecent(ref.trackingCode)"
              >
                {{ ref.trackingCode }}
              </button>
            }
          </div>
        }
      </search>

      @if (error()) {
        <div
          role="alert"
          class="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <svg lucideAlertCircle class="mt-0.5 h-5 w-5 shrink-0"></svg>
          <span>{{ error() }}</span>
        </div>
      }

      @if (trace(); as t) {
        <section class="ui-card space-y-4 p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div
                class="text-xs font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
              >
                Tracking code
              </div>
              <div class="mt-0.5 text-2xl font-bold tracking-wider">
                {{ t.order.trackingCode || t.order.id.slice(-6) }}
              </div>
              <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                <span class="capitalize">{{
                  t.order.orderType || 'dine-in'
                }}</span>
                · Placed {{ t.order.createdAt | date: 'medium' }}
              </div>
            </div>
            <div class="flex flex-col items-end gap-1.5">
              <span class="ui-badge" [class]="t.order.status">
                Order: {{ t.order.status }}
              </span>
              @if (t.delivery; as d) {
                <span class="ui-badge" [class]="d.status">
                  Delivery: {{ statusLabel(d.status) }}
                </span>
              }
            </div>
          </div>

          @if (
            t.order.status === 'cancelled' || t.delivery?.status === 'failed'
          ) {
            <div
              class="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              <svg lucideXCircle class="h-5 w-5 shrink-0"></svg>
              <span>
                @if (t.order.status === 'cancelled') {
                  This order was cancelled. Please contact the restaurant for
                  help.
                } @else {
                  Delivery attempt could not be completed. Please contact us to
                  reschedule.
                }
              </span>
            </div>
          } @else {
            <nav aria-label="Order progress">
              <ol class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                @for (step of progressSteps(); track step.key) {
                  <li
                    class="rounded-xl border px-3 py-2.5 text-xs"
                    [attr.aria-current]="
                      step.state === 'current' ? 'step' : null
                    "
                    [class]="
                      step.state === 'done'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200'
                        : step.state === 'current'
                          ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                          : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'
                    "
                  >
                    <div class="flex items-center gap-1.5 font-semibold">
                      @if (step.state === 'done') {
                        <svg
                          lucideCheckCircle2
                          class="h-3.5 w-3.5 shrink-0"
                        ></svg>
                      } @else if (step.state === 'current') {
                        <svg lucideClock class="h-3.5 w-3.5 shrink-0"></svg>
                      }
                      <span>{{ step.label }}</span>
                    </div>
                  </li>
                }
              </ol>
            </nav>
          }

          <div class="border-t pt-3">
            <h2 class="text-sm font-semibold">Order items</h2>
            <div class="mt-2 space-y-1.5">
              @for (item of t.order.items; track item.menuItemId + item.name) {
                <div class="flex items-center justify-between text-sm">
                  <span>
                    <strong>{{ item.quantity }}×</strong> {{ item.name }}
                  </span>
                  <span class="font-medium">
                    {{
                      item.price * item.quantity
                        | currency: 'KES ' : 'symbol' : '1.0-0'
                    }}
                  </span>
                </div>
              }
            </div>
            <div
              class="mt-3 flex items-center justify-between border-t pt-2 text-sm font-bold"
            >
              <span>Order total</span>
              <span>{{ t.total | currency: 'KES ' : 'symbol' : '1.0-0' }}</span>
            </div>
            @if (t.order.etaMinutes) {
              <p class="mt-2 text-xs text-[hsl(var(--muted-foreground))]">
                Estimated kitchen prep time: {{ t.order.etaMinutes }} min
              </p>
            }
          </div>
        </section>

        @if (t.delivery; as d) {
          <section class="ui-card space-y-4 p-5">
            <div class="flex items-center justify-between gap-2">
              <h2 class="flex items-center gap-2 text-sm font-semibold">
                <svg
                  lucideTruck
                  class="h-4 w-4 text-[hsl(var(--primary))]"
                ></svg>
                <span>Delivery tracking</span>
              </h2>
              <span class="ui-badge" [class]="d.status">
                {{ statusLabel(d.status) }}
              </span>
            </div>

            <div class="grid gap-3 text-sm sm:grid-cols-2">
              <div class="rounded-xl bg-[hsl(var(--muted))] p-3">
                <div
                  class="text-[11px] font-semibold uppercase text-[hsl(var(--muted-foreground))]"
                >
                  Destination
                </div>
                <div class="mt-1 flex items-start gap-1.5">
                  <svg lucideMapPin class="mt-0.5 h-4 w-4 shrink-0"></svg>
                  <span>{{ d.deliveryAddress }}</span>
                </div>
              </div>
              <div class="rounded-xl bg-[hsl(var(--muted))] p-3">
                <div
                  class="text-[11px] font-semibold uppercase text-[hsl(var(--muted-foreground))]"
                >
                  Rider &amp; ETA
                </div>
                <div class="mt-1 font-medium">
                  {{ d.riderName || 'Awaiting rider assignment' }}
                </div>
                @if (d.riderPhone) {
                  <a
                    [href]="'tel:' + d.riderPhone"
                    class="mt-0.5 inline-flex items-center gap-1 text-xs text-[hsl(var(--primary))] underline"
                  >
                    <svg lucidePhone class="h-3.5 w-3.5"></svg>
                    {{ d.riderPhone }}
                  </a>
                }
                <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  ETA:
                  {{
                    d.etaMinutes !== null && d.etaMinutes > 0
                      ? d.etaMinutes + ' min'
                      : 'Updating soon'
                  }}
                </div>
              </div>
            </div>

            @if (d.currentLocation) {
              <div class="text-xs text-[hsl(var(--muted-foreground))]">
                Latest location:
                <strong class="text-[hsl(var(--foreground))]">
                  {{ d.currentLocation }}
                </strong>
              </div>
            }

            <div class="space-y-2 border-t pt-3">
              <h3 class="text-xs font-semibold">Delivery timeline</h3>
              @if (d.trackingHistory.length === 0) {
                <p class="text-xs text-[hsl(var(--muted-foreground))]">
                  Updates will appear here once dispatched.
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
                        <span class="text-[hsl(var(--muted-foreground))]">
                          {{ ev.timestamp | date: 'short' }}
                        </span>
                        @if (ev.location) {
                          <span class="text-[hsl(var(--muted-foreground))]">
                            · {{ ev.location }}
                          </span>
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
          </section>
        }

        @if (canLeaveFeedback()) {
          <form
            class="ui-card space-y-4 p-5"
            (ngSubmit)="submitFeedback()"
            aria-labelledby="public-feedback-heading"
          >
            <div>
              <h2
                id="public-feedback-heading"
                class="flex items-center gap-2 text-sm font-semibold"
              >
                <svg lucideStar class="h-4 w-4 text-[hsl(var(--accent))]"></svg>
                <span>Rate your experience</span>
              </h2>
              <p class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Your feedback is matched directly to this order
                @if (t.delivery) {
                  <span> and delivery</span>
                }
                .
              </p>
            </div>

            <div
              class="grid gap-3"
              [class]="t.delivery ? 'sm:grid-cols-3' : 'sm:grid-cols-2'"
            >
              <div>
                <label class="ui-label" for="pt-food">Food quality</label>
                <select
                  id="pt-food"
                  name="foodRating"
                  class="ui-input"
                  [(ngModel)]="foodRating"
                >
                  @for (r of ratings; track r) {
                    <option [ngValue]="r">{{ r }} / 5</option>
                  }
                </select>
              </div>
              <div>
                <label class="ui-label" for="pt-service">Service</label>
                <select
                  id="pt-service"
                  name="serviceRating"
                  class="ui-input"
                  [(ngModel)]="serviceRating"
                >
                  @for (r of ratings; track r) {
                    <option [ngValue]="r">{{ r }} / 5</option>
                  }
                </select>
              </div>
              @if (t.delivery) {
                <div>
                  <label class="ui-label" for="pt-delivery">Delivery</label>
                  <select
                    id="pt-delivery"
                    name="deliveryRating"
                    class="ui-input"
                    [(ngModel)]="deliveryRating"
                  >
                    @for (r of ratings; track r) {
                      <option [ngValue]="r">{{ r }} / 5</option>
                    }
                  </select>
                </div>
              }
            </div>

            <div>
              <label class="ui-label" for="pt-comment"
                >Comment (optional)</label
              >
              <textarea
                id="pt-comment"
                name="comment"
                class="ui-input min-h-[72px]"
                [(ngModel)]="comment"
                placeholder="Tell us what went well or how we can improve…"
              ></textarea>
            </div>

            <button
              type="submit"
              class="ui-btn w-full"
              [disabled]="savingFeedback()"
            >
              {{ savingFeedback() ? 'Submitting…' : 'Submit feedback' }}
            </button>
          </form>
        } @else if (feedbackSubmitted() || t.hasFeedback) {
          <div
            class="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-700/40 dark:bg-emerald-900/20 dark:text-emerald-200"
          >
            <svg lucideCheckCircle2 class="h-5 w-5 shrink-0"></svg>
            <span
              >Thank you! Your feedback has been recorded for this order.</span
            >
          </div>
        }
      }
    </div>
  `,
})
export class PublicTrackComponent implements OnDestroy {
  readonly data = inject(DataService);
  private readonly notify = inject(NotifyService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  trackingCode = '';
  readonly loading = signal(false);
  readonly error = signal('');
  readonly trace = signal<PublicOrderTrace | null>(null);
  readonly recentOrders = signal(this.data.getRecentPublicTrackingCodes());

  readonly ratings = [5, 4, 3, 2, 1];
  foodRating = 5;
  serviceRating = 5;
  deliveryRating = 5;
  comment = '';
  readonly savingFeedback = signal(false);
  readonly feedbackSubmitted = signal(false);

  readonly progressSteps = computed<ProgressStep[]>(() => {
    const t = this.trace();
    if (!t) return [];

    if (t.delivery) {
      const stages = [
        { key: 'pending', label: 'Order placed' },
        { key: 'preparing', label: 'Preparing' },
        { key: 'ready', label: 'Ready' },
        { key: 'assigned', label: 'Rider assigned' },
        { key: 'picked_up', label: 'Picked up' },
        { key: 'in_transit', label: 'On the way' },
        { key: 'delivered', label: 'Delivered' },
      ];
      let currentIdx = 0;
      switch (t.delivery.status) {
        case 'delivered':
          currentIdx = 6;
          break;
        case 'in_transit':
          currentIdx = 5;
          break;
        case 'picked_up':
          currentIdx = 4;
          break;
        case 'assigned':
          currentIdx = 3;
          break;
        default:
          if (['ready', 'served', 'completed'].includes(t.order.status)) {
            currentIdx = 2;
          } else if (t.order.status === 'preparing') {
            currentIdx = 1;
          } else {
            currentIdx = 0;
          }
      }
      return stages.map((stage, idx) => ({
        ...stage,
        state:
          idx < currentIdx
            ? 'done'
            : idx === currentIdx
              ? 'current'
              : 'upcoming',
      }));
    }

    const stages = [
      { key: 'pending', label: 'Order placed' },
      { key: 'preparing', label: 'Preparing' },
      { key: 'ready', label: 'Ready' },
      { key: 'completed', label: 'Served / Completed' },
    ];
    let currentIdx = 0;
    if (['served', 'completed'].includes(t.order.status)) currentIdx = 3;
    else if (t.order.status === 'ready') currentIdx = 2;
    else if (t.order.status === 'preparing') currentIdx = 1;

    return stages.map((stage, idx) => ({
      ...stage,
      state:
        idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : 'upcoming',
    }));
  });

  readonly canLeaveFeedback = computed(() => {
    const t = this.trace();
    if (!t || t.hasFeedback || this.feedbackSubmitted()) return false;
    return (
      ['served', 'completed'].includes(t.order.status) ||
      t.delivery?.status === 'delivered'
    );
  });

  constructor() {
    const initialCode =
      this.route.snapshot.paramMap.get('code') ||
      this.route.snapshot.queryParamMap.get('code') ||
      '';
    if (initialCode) {
      this.trackingCode = initialCode;
      void this.lookup(false);
    }
  }

  ngOnDestroy() {
    this.data.ngOnDestroy();
  }

  statusLabel(status: string): string {
    return status.replace(/_/g, ' ');
  }

  selectRecent(code: string) {
    this.trackingCode = code;
    void this.lookup(true);
  }

  async lookup(updateUrl = true) {
    this.error.set('');
    this.feedbackSubmitted.set(false);
    const code = this.trackingCode.trim();
    if (!code) {
      this.error.set('Please enter your tracking code.');
      return;
    }

    if (updateUrl) {
      void this.router.navigate(['/track', code], { replaceUrl: true });
    }

    this.loading.set(true);
    try {
      const result = await this.data.tracePublicOrder(code);
      if (!result) {
        this.trace.set(null);
        this.error.set(
          'No order found for that tracking code. Please check and try again.'
        );
        return;
      }
      this.trace.set(result);
    } catch (e: unknown) {
      this.error.set(
        e instanceof Error ? e.message : 'Could not fetch order status.'
      );
    } finally {
      this.loading.set(false);
    }
  }

  async submitFeedback() {
    const t = this.trace();
    if (!t) return;
    const code = t.order.trackingCode || this.trackingCode.trim();
    this.savingFeedback.set(true);
    try {
      await this.data.submitPublicFeedback({
        trackingCode: code,
        foodRating: Number(this.foodRating),
        serviceRating: Number(this.serviceRating),
        deliveryRating: t.delivery ? Number(this.deliveryRating) : null,
        comment: this.comment.trim(),
      });
      this.feedbackSubmitted.set(true);
      this.trace.set({ ...t, hasFeedback: true });
      this.comment = '';
      this.notify.success('Thank you for your feedback!');
    } catch (e: unknown) {
      this.notify.error(
        e instanceof Error ? e.message : 'Could not submit feedback.'
      );
    } finally {
      this.savingFeedback.set(false);
    }
  }
}
