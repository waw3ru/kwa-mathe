import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import type { OrderStatus } from '../../../common';
import { StoreService } from '../../services';

@Component({
  selector: 'mathe-dashboard',
  standalone: true,
  imports: [CurrencyPipe, DecimalPipe],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>Service delivery and finance overview for Kwa Mathe.</p>
        </div>
        <button class="btn secondary" type="button" (click)="store.resetDemo()">Reset demo data</button>
      </div>

      <div class="grid-4">
        <div class="stat">
          <div class="stat-label">Total orders</div>
          <div class="stat-value">{{ totalOrders() }}</div>
          <div class="stat-sub">{{ pendingOrders() }} active right now</div>
        </div>
        <div class="stat">
          <div class="stat-label">Revenue (paid)</div>
          <div class="stat-value">{{ paidRevenue() | currency:'KES ':'symbol':'1.0-0' }}</div>
          <div class="stat-sub">{{ unpaidRevenue() | currency:'KES ':'symbol':'1.0-0' }} outstanding</div>
        </div>
        <div class="stat">
          <div class="stat-label">Food rating</div>
          <div class="stat-value">{{ avgFood() | number:'1.1-1' }} / 5</div>
          <div class="stat-sub">From {{ feedbackCount() }} feedback entries</div>
        </div>
        <div class="stat">
          <div class="stat-label">Service rating</div>
          <div class="stat-value">{{ avgService() | number:'1.1-1' }} / 5</div>
          <div class="stat-sub">Waiter performance average</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title">Order status</div>
          <div class="list">
            @for (s of statuses; track s) {
              <div class="list-item">
                <span class="badge" [class]="s">{{ s }}</span>
                <span class="mono">{{ statusCount(s) }}</span>
              </div>
            }
          </div>
        </div>
        <div class="card">
          <div class="card-title">Top items</div>
          @if (topItems().length === 0) {
            <div class="empty">No orders yet.</div>
          } @else {
            <div class="list">
              @for (item of topItems(); track item.name) {
                <div class="list-item">
                  <div>
                    <div>{{ item.name }}</div>
                    <div class="muted">{{ item.quantity }} sold</div>
                  </div>
                  <div class="mono">{{ item.revenue | currency:'KES ':'symbol':'1.0-0' }}</div>
                </div>
              }
            </div>
          }
        </div>
      </div>

      <div class="card">
        <div class="card-title">Recent orders</div>
        @if (recentOrders().length === 0) {
          <div class="empty">No orders yet. Create one from the Orders page.</div>
        } @else {
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Table</th>
                <th>Customer</th>
                <th>Waiter</th>
                <th>Status</th>
                <th class="right">Total</th>
              </tr>
            </thead>
            <tbody>
              @for (o of recentOrders(); track o.id) {
                <tr>
                  <td class="mono">{{ o.id.slice(-6) }}</td>
                  <td>{{ o.tableNumber }}</td>
                  <td>{{ o.customerName || 'Walk-in' }}</td>
                  <td>{{ o.waiterName }}</td>
                  <td><span class="badge" [class]="o.status">{{ o.status }}</span></td>
                  <td class="right mono">{{ orderTotal(o) | currency:'KES ':'symbol':'1.0-0' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
})
export class DashboardComponent {
  readonly store = inject(StoreService);
  readonly statuses: OrderStatus[] = ['pending', 'preparing', 'ready', 'served', 'completed', 'cancelled'];

  readonly totalOrders = computed(() => this.store.orders().length);
  readonly pendingOrders = computed(() => this.store.orders().filter((o) => ['pending', 'preparing', 'ready', 'served'].includes(o.status)).length);
  readonly feedbackCount = computed(() => this.store.feedback().length);
  readonly avgFood = computed(() => {
    const f = this.store.feedback();
    return f.length ? f.reduce((s, x) => s + x.foodRating, 0) / f.length : 0;
  });
  readonly avgService = computed(() => {
    const f = this.store.feedback();
    return f.length ? f.reduce((s, x) => s + x.serviceRating, 0) / f.length : 0;
  });
  readonly paidRevenue = computed(() =>
    this.store.payments().flatMap((p) => p.parts).filter((p) => p.status === 'paid' || p.status === 'reconciled').reduce((s, p) => s + p.amount, 0)
  );
  readonly unpaidRevenue = computed(() =>
    this.store.payments().flatMap((p) => p.parts).filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0)
  );
  readonly topItems = computed(() => {
    const map = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const o of this.store.orders()) {
      if (o.status === 'cancelled') continue;
      for (const i of o.items) {
        const cur = map.get(i.menuItemId) ?? { name: i.name, quantity: 0, revenue: 0 };
        cur.quantity += i.quantity;
        cur.revenue += i.quantity * i.price;
        map.set(i.menuItemId, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  });
  readonly recentOrders = computed(() => this.store.orders().slice(0, 8));

  statusCount(status: OrderStatus): number {
    return this.store.orders().filter((o) => o.status === status).length;
  }
  orderTotal(order: { items: { price: number; quantity: number }[] }): number {
    return order.items.reduce((s, i) => s + i.price * i.quantity, 0);
  }
}
