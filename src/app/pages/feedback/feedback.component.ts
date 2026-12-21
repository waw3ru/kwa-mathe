import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { DataService, NotifyService } from '../../services';
import { PaginationComponent } from '../../ui/pagination.component';
import { SearchSelectComponent } from '../../ui/search-select.component';

@Component({
  selector: 'mathe-feedback',
  standalone: true,
  imports: [FormsModule, DatePipe, PaginationComponent, SearchSelectComponent],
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
          Feedback
        </h1>
        <p class="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Rate food (chef) and service (waiter).
        </p>
      </div>

      <div class="ui-card p-4 space-y-4">
        <div class="text-sm font-semibold">Record feedback</div>
        <div>
          <label class="ui-label" for="fb-order">Order</label>
          <mathe-search-select
            [options]="orderOptions()"
            [ngModel]="orderId"
            (ngModelChange)="orderId = $event; onOrderChange()"
            placeholder="Select served/completed order"
            searchPlaceholder="Search orders…"
          />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="ui-label" for="fb-food">Food (chef)</label>
            <mathe-search-select
              [options]="ratingOptions"
              [ngModel]="foodRating.toString()"
              (ngModelChange)="foodRating = +$event"
              placeholder="Food rating"
            />
          </div>
          <div>
            <label class="ui-label" for="fb-service">Service (waiter)</label>
            <mathe-search-select
              [options]="ratingOptions"
              [ngModel]="serviceRating.toString()"
              (ngModelChange)="serviceRating = +$event"
              placeholder="Service rating"
            />
          </div>
        </div>
        @if (selectedOrder(); as o) {
          <div class="rounded-xl bg-[hsl(var(--muted))] px-3 py-2 text-sm">
            Chef: <strong>{{ o.chefName || 'N/A' }}</strong> · Waiter:
            <strong>{{ o.waiterName || 'N/A' }}</strong>
          </div>
        }
        <div>
          <label class="ui-label" for="fb-comment">Comment (optional)</label>
          <textarea
            id="fb-comment"
            class="ui-input min-h-[80px]"
            [(ngModel)]="comment"
            placeholder="What did the customer say?"
          ></textarea>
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
          [disabled]="saving()"
        >
          {{ saving() ? 'Saving…' : 'Save feedback' }}
        </button>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Avg food
          </div>
          <div class="mt-2 text-2xl font-bold">{{ avgFood() }} / 5</div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Avg service
          </div>
          <div class="mt-2 text-2xl font-bold">{{ avgService() }} / 5</div>
        </div>
      </div>

      <div class="ui-card p-4">
        <div class="mb-3 flex items-center justify-between gap-2">
          <div class="text-sm font-semibold">Recent feedback</div>
          <div class="w-40">
            <mathe-search-select
              [options]="filterOptions"
              [ngModel]="ratingFilter()"
              (ngModelChange)="ratingFilter.set($event); feedbackPage.set(1)"
              placeholder="All ratings"
            />
          </div>
        </div>
        @if (filteredFeedback().length === 0) {
          <p class="text-sm text-[hsl(var(--muted-foreground))]">
            No feedback recorded yet.
          </p>
        } @else {
          <div class="space-y-3">
            @for (f of pagedFeedback(); track f.id) {
              <div class="border-b pb-3 last:border-0 last:pb-0">
                <div class="flex items-center justify-between gap-2">
                  <div class="text-sm font-medium">
                    Order #{{ f.orderId.slice(-6) }}
                  </div>
                  <div class="text-xs text-[hsl(var(--muted-foreground))]">
                    {{ f.createdAt | date: 'short' }}
                  </div>
                </div>
                <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  Food {{ f.foodRating }}/5 ({{ f.chefName || '-' }}) · Service
                  {{ f.serviceRating }}/5 ({{ f.waiterName || '-' }})
                </div>
                @if (f.comment) {
                  <div class="mt-1 text-sm">{{ f.comment }}</div>
                }
              </div>
            }
          </div>
          <mathe-pagination
            [page]="feedbackPage()"
            [total]="filteredFeedback().length"
            [pageSize]="feedbackPageSize"
            (pageChange)="feedbackPage.set($event)"
          />
        }
      </div>
    </div>
  `,
})
export class FeedbackComponent {
  readonly data = inject(DataService);
  private readonly notify = inject(NotifyService);
  readonly orders = toSignal(this.data.orders$, {
    initialValue: this.data.orders,
  });
  readonly feedbackList = toSignal(this.data.feedback$, {
    initialValue: this.data.feedback,
  });
  readonly ratings = [5, 4, 3, 2, 1];
  readonly ratingOptions = this.ratings.map((n) => ({
    value: String(n),
    label: `${n} / 5`,
  }));
  readonly filterOptions = [
    { value: 'all', label: 'All ratings' },
    ...this.ratings.map((n) => ({ value: String(n), label: `${n} / 5` })),
  ];

  orderId = '';
  foodRating = 5;
  serviceRating = 5;
  comment = '';
  readonly error = signal('');
  readonly saving = signal(false);
  readonly ratingFilter = signal('all');
  readonly feedbackPage = signal(1);
  readonly feedbackPageSize = 6;

  readonly eligibleOrders = computed(() =>
    this.orders().filter((o) => ['served', 'completed'].includes(o.status))
  );
  readonly orderOptions = computed(() =>
    this.eligibleOrders().map((o) => ({
      value: o.id,
      label: `Table ${o.tableNumber} · #${o.id.slice(-6)}`,
      hint: o.customerName || 'Walk-in',
    }))
  );
  readonly filteredFeedback = computed(() => {
    const filter = this.ratingFilter();
    return filter === 'all'
      ? this.feedbackList()
      : this.feedbackList().filter((f) => String(f.foodRating) === filter);
  });
  readonly pagedFeedback = computed(() => {
    const start = (this.feedbackPage() - 1) * this.feedbackPageSize;
    return this.filteredFeedback().slice(start, start + this.feedbackPageSize);
  });
  selectedOrder() {
    return this.orders().find((o) => o.id === this.orderId);
  }
  onOrderChange() {
    this.error.set('');
  }

  async submit() {
    this.error.set('');
    const order = this.selectedOrder();
    if (!order) {
      this.error.set('Select an order.');
      return;
    }
    this.saving.set(true);
    try {
      await this.data.addFeedback({
        orderId: order.id,
        foodRating: Number(this.foodRating),
        serviceRating: Number(this.serviceRating),
        chefName: order.chefName,
        waiterName: order.waiterName,
        comment: this.comment.trim(),
      });
      this.notify.success('Feedback saved.');
      this.comment = '';
      this.orderId = '';
    } catch (e: unknown) {
      this.error.set(
        e instanceof Error ? e.message : 'Could not save feedback.'
      );
    } finally {
      this.saving.set(false);
    }
  }

  avgFood(): string {
    const f = this.feedbackList();
    return (
      f.length ? f.reduce((s, x) => s + x.foodRating, 0) / f.length : 0
    ).toFixed(1);
  }
  avgService(): string {
    const f = this.feedbackList();
    return (
      f.length ? f.reduce((s, x) => s + x.serviceRating, 0) / f.length : 0
    ).toFixed(1);
  }
}
