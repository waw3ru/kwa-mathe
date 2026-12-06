import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import type { EChartsOption } from 'echarts';
import { NgxEchartsDirective } from 'ngx-echarts';

import type { OrderStatus } from '../../../common';
import { DataService, ThemeService } from '../../services';

@Component({
  selector: 'mathe-dashboard',
  standalone: true,
  imports: [CurrencyPipe, DecimalPipe, NgxEchartsDirective],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]"
        >
          Owner
        </p>
        <h1
          class="mt-1 text-2xl font-bold"
          style="font-family:var(--font-display)"
        >
          Dashboard
        </h1>
        <p class="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Service and finance performance at a glance.
        </p>
      </div>

      <div class="grid grid-cols-2 gap-3">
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
      </div>

      <div class="grid gap-3 lg:grid-cols-2">
        <div class="ui-card p-4">
          <div class="mb-3 text-sm font-semibold">Revenue · last 7 days</div>
          <div echarts [options]="revenueChart()" class="h-64 w-full"></div>
        </div>
        <div class="ui-card p-4">
          <div class="mb-3 text-sm font-semibold">Order mix</div>
          <div echarts [options]="statusChart()" class="h-64 w-full"></div>
        </div>
      </div>

      <div class="ui-card p-4">
        <div class="mb-3 text-sm font-semibold">Order status</div>
        <div class="space-y-2">
          @for (s of statuses; track s) {
            <div class="flex items-center justify-between gap-3">
              <span class="ui-badge" [class]="s">{{ s }}</span>
              <span class="text-sm font-semibold">{{ statusCount(s) }}</span>
            </div>
          }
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
export class DashboardComponent {
  readonly data = inject(DataService);
  readonly theme = inject(ThemeService);
  readonly statuses: OrderStatus[] = [
    'pending',
    'preparing',
    'ready',
    'served',
    'completed',
    'cancelled',
  ];

  readonly totalOrders = computed(() => this.data.orders().length);
  readonly activeOrders = computed(
    () =>
      this.data
        .orders()
        .filter((o) =>
          ['pending', 'preparing', 'ready', 'served'].includes(o.status)
        ).length
  );
  readonly feedbackCount = computed(() => this.data.feedback().length);
  readonly avgFood = computed(() => {
    const f = this.data.feedback();
    return f.length ? f.reduce((s, x) => s + x.foodRating, 0) / f.length : 0;
  });
  readonly avgService = computed(() => {
    const f = this.data.feedback();
    return f.length ? f.reduce((s, x) => s + x.serviceRating, 0) / f.length : 0;
  });
  readonly paidRevenue = computed(() =>
    this.data
      .payments()
      .flatMap((p) => p.parts)
      .filter((p) => p.status === 'paid' || p.status === 'reconciled')
      .reduce((s, p) => s + p.amount, 0)
  );
  readonly unpaidRevenue = computed(() =>
    this.data
      .payments()
      .flatMap((p) => p.parts)
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + p.amount, 0)
  );
  readonly topItems = computed(() => {
    const map = new Map<
      string,
      { name: string; quantity: number; revenue: number }
    >();
    for (const o of this.data.orders()) {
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
  readonly recentOrders = computed(() => this.data.orders().slice(0, 8));

  readonly revenueChart = computed<EChartsOption>(() => {
    const days: { label: string; key: string; value: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const day = new Date(now);
      day.setDate(now.getDate() - i);
      const key = day.toISOString().slice(0, 10);
      days.push({
        key,
        label: day.toLocaleDateString(undefined, { weekday: 'short' }),
        value: 0,
      });
    }
    const index = new Map(days.map((d, i) => [d.key, i]));
    for (const payment of this.data.payments()) {
      for (const part of payment.parts) {
        if (part.status !== 'paid' && part.status !== 'reconciled') continue;
        const key = new Date(part.createdAt).toISOString().slice(0, 10);
        const i = index.get(key);
        if (i !== undefined) days[i].value += part.amount;
      }
    }
    const primary = this.theme.current.primaryColor;
    const accent = this.theme.current.accentColor;
    return {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (value) => `KES ${Number(value).toLocaleString()}`,
      },
      grid: { left: 6, right: 12, top: 16, bottom: 6, containLabel: true },
      xAxis: {
        type: 'category',
        data: days.map((d) => d.label),
        axisTick: { show: false },
      },
      yAxis: { type: 'value', splitLine: { lineStyle: { opacity: 0.15 } } },
      series: [
        {
          type: 'bar',
          data: days.map((d) => d.value),
          barWidth: '46%',
          itemStyle: { color: primary, borderRadius: [6, 6, 0, 0] },
          emphasis: { itemStyle: { color: accent } },
        },
      ],
    };
  });

  readonly statusChart = computed<EChartsOption>(() => {
    const palette = [
      this.theme.current.accentColor,
      '#4f8a5b',
      '#d98c3f',
      '#5b7fc7',
      '#8a5bbf',
      '#b85c5c',
    ];
    return {
      tooltip: { trigger: 'item' },
      legend: {
        bottom: 0,
        icon: 'circle',
        textStyle: { fontSize: 11 },
      },
      series: [
        {
          type: 'pie',
          radius: ['48%', '72%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderWidth: 2, borderColor: 'transparent' },
          label: { show: false },
          data: this.statuses.map((status, i) => ({
            name: status,
            value: this.statusCount(status),
            itemStyle: { color: palette[i % palette.length] },
          })),
        },
      ],
    };
  });

  statusCount(status: OrderStatus): number {
    return this.data.orders().filter((o) => o.status === status).length;
  }
}
