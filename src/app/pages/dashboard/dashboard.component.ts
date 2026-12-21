import { CurrencyPipe, DecimalPipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { ChartData, ChartOptions } from 'chart.js';
import { NgChartsModule } from 'ng2-charts';

import type { OrderStatus } from '../../../common';
import { DataService, ThemeService } from '../../services';

@Component({
  selector: 'mathe-dashboard',
  standalone: true,
  imports: [CurrencyPipe, DecimalPipe, NgChartsModule],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
        >
          Owner
        </p>
        <h1 class="ui-page-title mt-1 text-2xl font-bold">Dashboard</h1>
        <p class="ui-page-subtitle mt-1 text-sm">
          Service and finance performance at a glance.
        </p>
      </div>

      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Orders
          </div>
          <div class="mt-2 text-2xl font-bold">{{ totalOrders() }}</div>
          <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            {{ activeOrders() }} active
          </div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Paid revenue
          </div>
          <div class="mt-2 text-2xl font-bold">
            {{ paidRevenue() | currency: 'KES ' : 'symbol' : '1.0-0' }}
          </div>
          <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            {{ unpaidRevenue() | currency: 'KES ' : 'symbol' : '1.0-0' }}
            outstanding
          </div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Food rating
          </div>
          <div class="mt-2 text-2xl font-bold">
            {{ avgFood() | number: '1.1-1' }} / 5
          </div>
          <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            {{ feedbackCount() }} reviews
          </div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Service rating
          </div>
          <div class="mt-2 text-2xl font-bold">
            {{ avgService() | number: '1.1-1' }} / 5
          </div>
          <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            Waiter average
          </div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Deliveries
          </div>
          <div class="mt-2 text-2xl font-bold">{{ totalDeliveries() }}</div>
          <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            {{ activeDeliveries() }} active
          </div>
        </div>
        <div class="ui-card p-4">
          <div
            class="text-[11px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]"
          >
            Delivery rating
          </div>
          <div class="mt-2 text-2xl font-bold">
            {{ avgDelivery() | number: '1.1-1' }} / 5
          </div>
          <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            Rider average
          </div>
        </div>
      </div>

      <div class="grid gap-3 lg:grid-cols-2">
        <div class="ui-card p-4">
          <div class="mb-3 text-sm font-semibold">Revenue distribution</div>
          <div class="h-64">
            <canvas
              baseChart
              [type]="'doughnut'"
              [data]="revenueDistribution()"
              [options]="doughnutOptions"
            ></canvas>
          </div>
        </div>

        <div class="ui-card p-4">
          <div class="mb-3 text-sm font-semibold">
            Order status distribution
          </div>
          <div class="h-64">
            <canvas
              baseChart
              [type]="'doughnut'"
              [data]="orderStatusDistribution()"
              [options]="doughnutOptions"
            ></canvas>
          </div>
        </div>
      </div>

      <div class="ui-card p-4">
        <div class="mb-3 text-sm font-semibold">Top items</div>
        @if (topItems().length === 0) {
          <p class="text-sm text-[hsl(var(--muted-foreground))]">
            No orders yet.
          </p>
        } @else {
          <div class="space-y-3">
            @for (item of topItems(); track item.name) {
              <div class="flex items-center justify-between gap-3">
                <div>
                  <div class="text-sm font-medium">{{ item.name }}</div>
                  <div class="text-xs text-[hsl(var(--muted-foreground))]">
                    {{ item.quantity }} sold
                  </div>
                </div>
                <div class="text-sm font-semibold">
                  {{ item.revenue | currency: 'KES ' : 'symbol' : '1.0-0' }}
                </div>
              </div>
            }
          </div>
        }
      </div>

      <div class="ui-card p-4">
        <div class="mb-3 text-sm font-semibold">Recent orders</div>
        @if (recentOrders().length === 0) {
          <p class="text-sm text-[hsl(var(--muted-foreground))]">
            No orders yet.
          </p>
        } @else {
          <div class="space-y-3">
            @for (o of recentOrders(); track o.id) {
              <div
                class="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
              >
                <div class="min-w-0">
                  <div class="text-sm font-medium">
                    Table {{ o.tableNumber }} ·
                    {{ o.customerName || 'Walk-in' }}
                  </div>
                  <div class="text-xs text-[hsl(var(--muted-foreground))]">
                    {{ o.waiterName || 'Unassigned' }}
                  </div>
                </div>
                <div class="text-right">
                  <span class="ui-badge" [class]="o.status">{{
                    o.status
                  }}</span>
                  <div class="mt-1 text-xs font-semibold">
                    {{
                      data.orderTotal(o) | currency: 'KES ' : 'symbol' : '1.0-0'
                    }}
                  </div>
                </div>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class DashboardComponent implements OnDestroy {
  readonly data = inject(DataService);
  readonly theme = inject(ThemeService);
  readonly orders = toSignal(this.data.orders$, {
    initialValue: this.data.orders,
  });
  readonly deliveries = toSignal(this.data.deliveries$, {
    initialValue: this.data.deliveries,
  });
  readonly payments = toSignal(this.data.payments$, {
    initialValue: this.data.payments,
  });
  readonly feedback = toSignal(this.data.feedback$, {
    initialValue: this.data.feedback,
  });
  readonly statuses: OrderStatus[] = [
    'pending',
    'preparing',
    'ready',
    'served',
    'completed',
    'cancelled',
  ];
  readonly doughnutOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          padding: 12,
        },
      },
    },
  };

  readonly totalOrders = computed(() => this.orders().length);
  readonly activeOrders = computed(
    () =>
      this.orders().filter((o) =>
        ['pending', 'preparing', 'ready', 'served'].includes(o.status)
      ).length
  );
  readonly feedbackCount = computed(() => this.feedback().length);
  readonly avgFood = computed(() => {
    const f = this.feedback();
    return f.length ? f.reduce((s, x) => s + x.foodRating, 0) / f.length : 0;
  });
  readonly avgService = computed(() => {
    const f = this.feedback();
    return f.length ? f.reduce((s, x) => s + x.serviceRating, 0) / f.length : 0;
  });
  readonly totalDeliveries = computed(() => this.deliveries().length);
  readonly activeDeliveries = computed(
    () =>
      this.deliveries().filter((d) =>
        ['pending', 'assigned', 'picked_up', 'in_transit'].includes(d.status)
      ).length
  );
  readonly avgDelivery = computed(() => {
    const f = this.feedback().filter(
      (x) => x.deliveryRating != null && Number.isFinite(x.deliveryRating)
    );
    return f.length
      ? f.reduce((s, x) => s + Number(x.deliveryRating), 0) / f.length
      : 0;
  });
  readonly paidRevenue = computed(() =>
    this.payments()
      .flatMap((p) => p.parts)
      .filter((p) => p.status === 'paid' || p.status === 'reconciled')
      .reduce((s, p) => s + p.amount, 0)
  );
  readonly unpaidRevenue = computed(() =>
    this.payments()
      .flatMap((p) => p.parts)
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + p.amount, 0)
  );
  readonly revenueDistribution = computed<
    ChartData<'doughnut', number[], string>
  >(() => {
    const parts = this.payments().flatMap((payment) => payment.parts);
    const paid = parts
      .filter((part) => part.status === 'paid')
      .reduce((sum, part) => sum + part.amount, 0);
    const reconciled = parts
      .filter((part) => part.status === 'reconciled')
      .reduce((sum, part) => sum + part.amount, 0);
    const outstanding = parts
      .filter((part) => part.status === 'pending')
      .reduce((sum, part) => sum + part.amount, 0);
    const failed = parts
      .filter((part) => part.status === 'failed')
      .reduce((sum, part) => sum + part.amount, 0);

    return {
      labels: ['Paid', 'Reconciled', 'Outstanding', 'Failed'],
      datasets: [
        {
          data: [paid, reconciled, outstanding, failed],
          backgroundColor: ['#18321f', '#d4a24a', '#94a3b8', '#ef4444'],
          borderWidth: 0,
          hoverOffset: 4,
        },
      ],
    };
  });
  readonly orderStatusDistribution = computed<
    ChartData<'doughnut', number[], string>
  >(() => ({
    labels: this.statuses.map(
      (status) => status.charAt(0).toUpperCase() + status.slice(1)
    ),
    datasets: [
      {
        data: this.statuses.map((status) => this.statusCount(status)),
        backgroundColor: [
          '#94a3b8',
          '#60a5fa',
          '#d4a24a',
          '#8b5cf6',
          '#18321f',
          '#ef4444',
        ],
        borderWidth: 0,
        hoverOffset: 4,
      },
    ],
  }));
  readonly topItems = computed(() => {
    const map = new Map<
      string,
      { name: string; quantity: number; revenue: number }
    >();
    for (const o of this.orders()) {
      if (o.status === 'cancelled') continue;
      for (const i of o.items) {
        const cur = map.get(i.menuItemId) ?? {
          name: i.name,
          quantity: 0,
          revenue: 0,
        };
        cur.quantity += i.quantity;
        cur.revenue += i.quantity * i.price;
        map.set(i.menuItemId, cur);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  });
  readonly recentOrders = computed(() => this.orders().slice(0, 8));

  statusCount(status: OrderStatus): number {
    return this.orders().filter((o) => o.status === status).length;
  }

  ngOnDestroy() {
    this.data.ngOnDestroy();
  }
}
