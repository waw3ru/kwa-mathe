import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';

import type { Order, OrderStatus } from '../../../common';
import { StoreService } from '../../services';

@Component({
  selector: 'mathe-kitchen',
  standalone: true,
  imports: [DatePipe, FormsModule],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Kitchen</h1>
          <p>See incoming orders, set ETA, and update preparation status.</p>
        </div>
      </div>

      <div class="grid-3">
        @for (col of columns; track col.status) {
          <div class="card">
            <div class="card-title">
              <span>{{ col.label }}</span>
              <span class="badge" [class]="col.status">{{ ordersByStatus(col.status).length }}</span>
            </div>
            @if (ordersByStatus(col.status).length === 0) {
              <div class="empty">No orders.</div>
            } @else {
              <div class="stack">
                @for (o of ordersByStatus(col.status); track o.id) {
                  <div class="card" style="padding:14px; border-color:#edf0ea; background:#fbfcfa;">
                    <div class="row" style="justify-content:space-between; align-items:flex-start;">
                      <div>
                        <div><strong>Table {{ o.tableNumber }}</strong> <span class="muted">#{{ o.id.slice(-6) }}</span></div>
                        <div class="muted">{{ o.createdAt | date:'shortTime' }} · {{ o.waiterName || 'Unassigned' }}</div>
                      </div>
                      <span class="badge" [class]="o.status">{{ o.status }}</span>
                    </div>
                    <div class="divider"></div>
                    <div class="stack" style="gap:4px;">
                      @for (i of o.items; track i.menuItemId + i.name) {
                        <div class="row" style="justify-content:space-between;">
                          <span>{{ i.quantity }} x {{ i.name }}</span>
                          <span class="muted">{{ i.chefName }}</span>
                        </div>
                      }
                    </div>
                    @if (o.notes) {
                      <div class="notice" style="margin-top:10px;">Note: {{ o.notes }}</div>
                    }
                    <div class="divider"></div>
                    <div class="row" style="justify-content:space-between;">
                      <label class="muted" style="display:flex; align-items:center; gap:8px;" [attr.for]="'eta-' + o.id">
                        ETA (min)
                        <input [attr.id]="'eta-' + o.id" type="number" min="1" [ngModel]="o.etaMinutes ?? ''" (ngModelChange)="setEta(o, $event)" style="width:84px; padding:6px 8px; border-radius:8px; border:1px solid #d5ddd0;" />
                      </label>
                      <span class="muted">{{ o.etaMinutes ? o.etaMinutes + ' min' : 'No ETA' }}</span>
                    </div>
                    <div class="row" style="margin-top:10px;">
                      @if (o.status === 'pending') {
                        <button class="btn sm" type="button" (click)="setStatus(o, 'preparing')">Start preparing</button>
                        <button class="btn sm danger" type="button" (click)="setStatus(o, 'cancelled')">Cancel</button>
                      }
                      @if (o.status === 'preparing') {
                        <button class="btn sm gold" type="button" (click)="setStatus(o, 'ready')">Mark ready</button>
                      }
                      @if (o.status === 'ready') {
                        <span class="muted">Waiting for waiter to serve.</span>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>

      <div class="card">
        <div class="card-title">Recently served / completed</div>
        @if (doneOrders().length === 0) {
          <div class="empty">Nothing completed yet.</div>
        } @else {
          <table>
            <thead><tr><th>Order</th><th>Table</th><th>Waiter</th><th>Status</th><th>Updated</th></tr></thead>
            <tbody>
              @for (o of doneOrders(); track o.id) {
                <tr>
                  <td class="mono">#{{ o.id.slice(-6) }}</td>
                  <td>{{ o.tableNumber }}</td>
                  <td>{{ o.waiterName }}</td>
                  <td><span class="badge" [class]="o.status">{{ o.status }}</span></td>
                  <td>{{ o.updatedAt | date:'short' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
})
export class KitchenComponent {
  readonly store = inject(StoreService);
  readonly columns: { status: OrderStatus; label: string }[] = [
    { status: 'pending', label: 'Pending' },
    { status: 'preparing', label: 'Preparing' },
    { status: 'ready', label: 'Ready for pickup' },
  ];

  readonly doneOrders = computed(() =>
    this.store.orders().filter((o) => ['served', 'completed', 'cancelled'].includes(o.status)).slice(0, 10)
  );

  ordersByStatus(status: OrderStatus): Order[] {
    return this.store.orders().filter((o) => o.status === status);
  }

  setStatus(order: Order, status: OrderStatus) {
    this.store.updateOrderStatus(order.id, status, order.etaMinutes);
  }

  setEta(order: Order, value: string | number) {
    const n = Number(value);
    this.store.updateOrderStatus(order.id, order.status, Number.isFinite(n) && n > 0 ? n : null);
  }
}
