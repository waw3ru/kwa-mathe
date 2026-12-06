import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { StoreService } from '../../services';

@Component({
  selector: 'mathe-feedback',
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Feedback</h1>
          <p>Collect customer ratings for food (chef) and service (waiter).</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title">Record feedback</div>
          <div class="stack">
            <div class="field">
              <label for="fb-order">Order</label>
              <select id="fb-order" [(ngModel)]="orderId" (ngModelChange)="onOrderChange()">
                <option value="">Select completed/served order</option>
                @for (o of eligibleOrders(); track o.id) {
                  <option [value]="o.id">Table {{ o.tableNumber }} · #{{ o.id.slice(-6) }} · {{ o.customerName || 'Walk-in' }}</option>
                }
              </select>
            </div>
            <div class="grid-2">
              <div class="field">
                <label for="fb-food">Food rating (chef)</label>
                <select id="fb-food" [(ngModel)]="foodRating">
                  @for (n of ratings; track n) { <option [ngValue]="n">{{ n }} / 5</option> }
                </select>
              </div>
              <div class="field">
                <label for="fb-service">Service rating (waiter)</label>
                <select id="fb-service" [(ngModel)]="serviceRating">
                  @for (n of ratings; track n) { <option [ngValue]="n">{{ n }} / 5</option> }
                </select>
              </div>
            </div>
            @if (selectedOrder(); as o) {
              <div class="notice">Chef: <strong>{{ o.chefName || 'N/A' }}</strong> · Waiter: <strong>{{ o.waiterName || 'N/A' }}</strong></div>
            }
            <div class="field">
              <label for="fb-comment">Comment (optional)</label>
              <textarea id="fb-comment" [(ngModel)]="comment" placeholder="What did the customer say?"></textarea>
            </div>
            @if (error()) { <div class="notice" style="background:#fdeceb;border-color:#f2d3ce;color:#8a2f24;">{{ error() }}</div> }
            @if (saved()) { <div class="notice" style="background:#e6f3e8;border-color:#cfe3d2;color:#2f6a3a;">Feedback saved.</div> }
            <button class="btn" type="button" (click)="submit()">Save feedback</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Performance summary</div>
          <div class="grid-2">
            <div class="stat">
              <div class="stat-label">Avg food rating</div>
              <div class="stat-value">{{ avgFood() }} / 5</div>
              <div class="stat-sub">Chef performance</div>
            </div>
            <div class="stat">
              <div class="stat-label">Avg service rating</div>
              <div class="stat-value">{{ avgService() }} / 5</div>
              <div class="stat-sub">Waiter performance</div>
            </div>
          </div>
          <div class="divider" style="margin:14px 0;"></div>
          <div class="stack">
            <div>
              <div class="muted" style="margin-bottom:8px; font-weight:700;">By chef</div>
              @for (row of byChef(); track row.name) {
                <div class="list-item"><span>{{ row.name }}</span><span class="mono">{{ row.avg }} / 5 ({{ row.count }})</span></div>
              }
              @if (byChef().length === 0) { <div class="muted">No data yet.</div> }
            </div>
            <div>
              <div class="muted" style="margin-bottom:8px; font-weight:700;">By waiter</div>
              @for (row of byWaiter(); track row.name) {
                <div class="list-item"><span>{{ row.name }}</span><span class="mono">{{ row.avg }} / 5 ({{ row.count }})</span></div>
              }
              @if (byWaiter().length === 0) { <div class="muted">No data yet.</div> }
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Recent feedback</div>
        @if (store.feedback().length === 0) {
          <div class="empty">No feedback recorded yet.</div>
        } @else {
          <table>
            <thead>
              <tr><th>Time</th><th>Order</th><th>Chef</th><th>Food</th><th>Waiter</th><th>Service</th><th>Comment</th></tr>
            </thead>
            <tbody>
              @for (f of store.feedback(); track f.id) {
                <tr>
                  <td>{{ f.createdAt | date:'short' }}</td>
                  <td class="mono">#{{ f.orderId.slice(-6) }}</td>
                  <td>{{ f.chefName || '-' }}</td>
                  <td class="mono">{{ f.foodRating }}/5</td>
                  <td>{{ f.waiterName || '-' }}</td>
                  <td class="mono">{{ f.serviceRating }}/5</td>
                  <td>{{ f.comment || '-' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
})
export class FeedbackComponent {
  readonly store = inject(StoreService);
  readonly ratings = [5, 4, 3, 2, 1];

  orderId = '';
  foodRating = 5;
  serviceRating = 5;
  comment = '';
  error = signal('');
  saved = signal(false);

  readonly eligibleOrders = computed(() =>
    this.store.orders().filter((o) => ['served', 'completed'].includes(o.status))
  );

  selectedOrder() {
    return this.store.orders().find((o) => o.id === this.orderId);
  }

  onOrderChange() { this.error.set(''); this.saved.set(false); }

  submit() {
    this.error.set('');
    this.saved.set(false);
    const order = this.selectedOrder();
    if (!order) { this.error.set('Select an order.'); return; }
    this.store.addFeedback({
      orderId: order.id,
      foodRating: Number(this.foodRating),
      serviceRating: Number(this.serviceRating),
      chefName: order.chefName,
      waiterName: order.waiterName,
      comment: this.comment.trim(),
    });
    this.comment = '';
    this.saved.set(true);
  }

  avgFood(): string {
    const f = this.store.feedback();
    return (f.length ? f.reduce((s, x) => s + x.foodRating, 0) / f.length : 0).toFixed(1);
  }
  avgService(): string {
    const f = this.store.feedback();
    return (f.length ? f.reduce((s, x) => s + x.serviceRating, 0) / f.length : 0).toFixed(1);
  }
  byChef() { return this.groupAvg(this.store.feedback().map((f) => ({ name: f.chefName || 'Unknown', value: f.foodRating }))); }
  byWaiter() { return this.groupAvg(this.store.feedback().map((f) => ({ name: f.waiterName || 'Unknown', value: f.serviceRating }))); }

  private groupAvg(rows: { name: string; value: number }[]) {
    const map = new Map<string, { name: string; sum: number; count: number }>();
    for (const r of rows) {
      const cur = map.get(r.name) ?? { name: r.name, sum: 0, count: 0 };
      cur.sum += r.value;
      cur.count += 1;
      map.set(r.name, cur);
    }
    return Array.from(map.values()).map((x) => ({ name: x.name, avg: (x.sum / x.count).toFixed(1), count: x.count }));
  }
}
