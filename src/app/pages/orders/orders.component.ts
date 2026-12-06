import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import type { OrderItem } from '../../../common';
import { StoreService } from '../../services';

@Component({
  selector: 'mathe-orders',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, DatePipe],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Orders</h1>
          <p>Take customer orders and track them through service.</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title">New order</div>
          <div class="stack">
            <div class="grid-2">
              <div class="field">
                <label for="ord-table">Table number</label>
                <input id="ord-table" [(ngModel)]="tableNumber" placeholder="e.g. T4" />
              </div>
              <div class="field">
                <label for="ord-party">Party size</label>
                <input id="ord-party" type="number" min="1" [(ngModel)]="partySize" />
              </div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label for="ord-name">Customer name</label>
                <input id="ord-name" [(ngModel)]="customerName" placeholder="Name (optional)" />
              </div>
              <div class="field">
                <label for="ord-phone">Customer phone</label>
                <input id="ord-phone" [(ngModel)]="customerPhone" placeholder="07..." />
              </div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label for="ord-waiter">Waiter</label>
                <select id="ord-waiter" [(ngModel)]="waiterName">
                  <option value="">Select waiter</option>
                  @for (w of store.waiters(); track w.id) {
                    <option [value]="w.name">{{ w.name }}</option>
                  }
                </select>
              </div>
              <div class="field">
                <label for="ord-notes">Notes</label>
                <input id="ord-notes" [(ngModel)]="notes" placeholder="Allergies, requests..." />
              </div>
            </div>

            <div class="divider"></div>
            <div class="field">
              <label for="ord-item">Add menu item</label>
              <div class="row">
                <select id="ord-item" [(ngModel)]="selectedMenuId" style="flex:1">
                  <option value="">Select available item</option>
                  @for (m of store.availableMenu(); track m.id) {
                    <option [value]="m.id">{{ m.name }} - {{ m.price | currency:'KES ':'symbol':'1.0-0' }}</option>
                  }
                </select>
                <input type="number" min="1" [(ngModel)]="selectedQty" style="width:90px" />
                <button class="btn secondary" type="button" (click)="addItem()">Add</button>
              </div>
            </div>

            @if (draftItems().length > 0) {
              <div class="list">
                @for (it of draftItems(); track it.menuItemId; let i = $index) {
                  <div class="list-item">
                    <div>
                      <div>{{ it.name }} <span class="muted">x{{ it.quantity }}</span></div>
                      <div class="muted">{{ it.chefName }}</div>
                    </div>
                    <div class="row">
                      <span class="mono">{{ it.price * it.quantity | currency:'KES ':'symbol':'1.0-0' }}</span>
                      <button class="btn danger sm" type="button" (click)="removeItem(i)">Remove</button>
                    </div>
                  </div>
                }
              </div>
              <div class="row" style="justify-content: space-between;">
                <strong>Total</strong>
                <strong class="mono">{{ draftTotal() | currency:'KES ':'symbol':'1.0-0' }}</strong>
              </div>
            } @else {
              <div class="muted">No items added yet.</div>
            }

            @if (error()) { <div class="notice" style="background:#fdeceb;border-color:#f2d3ce;color:#8a2f24;">{{ error() }}</div> }
            <button class="btn" type="button" (click)="submit()" [disabled]="draftItems().length === 0">Send order to kitchen</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Active orders <span class="muted">{{ activeOrders().length }}</span></div>
          @if (activeOrders().length === 0) {
            <div class="empty">No active orders.</div>
          } @else {
            <div class="list">
              @for (o of activeOrders(); track o.id) {
                <div class="list-item" style="align-items:flex-start;">
                  <div>
                    <div><strong>Table {{ o.tableNumber }}</strong> <span class="muted">#{{ o.id.slice(-6) }}</span></div>
                    <div class="muted">{{ o.customerName || 'Walk-in' }} · {{ o.items.length }} item(s) · {{ o.waiterName || 'Unassigned' }}</div>
                    <div class="muted">ETA: {{ o.etaMinutes !== null && o.etaMinutes > 0 ? o.etaMinutes + ' min' : 'not set' }}</div>
                  </div>
                  <div class="stack" style="align-items:flex-end;">
                    <span class="badge" [class]="o.status">{{ o.status }}</span>
                    <span class="mono">{{ store.orderTotal(o) | currency:'KES ':'symbol':'1.0-0' }}</span>
                    @if (o.status === 'ready') {
                      <button class="btn sm" type="button" (click)="markServed(o.id)">Mark served</button>
                    }
                    @if (o.status === 'served') {
                      <button class="btn sm gold" type="button" (click)="goToPay(o.id)">Request payment</button>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </div>

      <div class="card">
        <div class="card-title">All orders</div>
        @if (store.orders().length === 0) {
          <div class="empty">No orders yet.</div>
        } @else {
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Table</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Waiter</th>
                <th>Status</th>
                <th class="right">Total</th>
              </tr>
            </thead>
            <tbody>
              @for (o of store.orders(); track o.id) {
                <tr>
                  <td>{{ o.createdAt | date:'shortTime' }}</td>
                  <td>{{ o.tableNumber }}</td>
                  <td>{{ o.customerName || 'Walk-in' }}</td>
                  <td>{{ summarize(o.items) }}</td>
                  <td>{{ o.waiterName }}</td>
                  <td><span class="badge" [class]="o.status">{{ o.status }}</span></td>
                  <td class="right mono">{{ store.orderTotal(o) | currency:'KES ':'symbol':'1.0-0' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
})
export class OrdersComponent {
  readonly store = inject(StoreService);
  readonly router = inject(Router);

  tableNumber = '';
  customerName = '';
  customerPhone = '';
  partySize = 1;
  waiterName = '';
  notes = '';
  selectedMenuId = '';
  selectedQty = 1;
  error = signal('');
  draftItems = signal<OrderItem[]>([]);

  readonly draftTotal = computed(() => this.draftItems().reduce((s, i) => s + i.price * i.quantity, 0));
  readonly activeOrders = computed(() => this.store.orders().filter((o) => !['completed', 'cancelled'].includes(o.status)));

  addItem() {
    const menu = this.store.menu().find((m) => m.id === this.selectedMenuId);
    if (!menu || this.selectedQty < 1) return;
    this.draftItems.update((items) => {
      const existing = items.find((i) => i.menuItemId === menu.id);
      if (existing) {
        return items.map((i) => i.menuItemId === menu.id ? { ...i, quantity: i.quantity + this.selectedQty } : i);
      }
      return [...items, { menuItemId: menu.id, name: menu.name, price: menu.price, quantity: this.selectedQty, chefName: menu.chefName }];
    });
    this.selectedMenuId = '';
    this.selectedQty = 1;
  }

  removeItem(index: number) {
    this.draftItems.update((items) => items.filter((_, i) => i !== index));
  }

  submit() {
    this.error.set('');
    if (!this.tableNumber.trim()) { this.error.set('Table number is required.'); return; }
    if (this.draftItems().length === 0) { this.error.set('Add at least one menu item.'); return; }
    this.store.createOrder({
      tableNumber: this.tableNumber.trim(),
      customerName: this.customerName.trim(),
      customerPhone: this.customerPhone.trim(),
      partySize: Math.max(1, Number(this.partySize) || 1),
      waiterName: this.waiterName,
      notes: this.notes.trim(),
      items: this.draftItems(),
    });
    this.tableNumber = '';
    this.customerName = '';
    this.customerPhone = '';
    this.partySize = 1;
    this.notes = '';
    this.draftItems.set([]);
  }

  markServed(orderId: string) {
    this.store.updateOrderStatus(orderId, 'served', null);
  }

  goToPay(orderId: string) {
    this.router.navigate(['/payments'], { queryParams: { orderId } });
  }

  summarize(items: OrderItem[]): string {
    return items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
  }
}
