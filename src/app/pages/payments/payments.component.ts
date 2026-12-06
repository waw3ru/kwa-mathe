import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import type { Order, Payment, PaymentMethod } from '../../../common';
import { StoreService } from '../../services';

@Component({
  selector: 'mathe-payments',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, DatePipe],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Payments</h1>
          <p>Collect payments, split bills, reconcile, and issue receipts.</p>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Create payment</div>
        <div class="grid-3">
          <div class="field">
            <label for="pay-order">Order</label>
            <select id="pay-order" [(ngModel)]="selectedOrderId" (ngModelChange)="onOrderChange()">
              <option value="">Select order</option>
              @for (o of payableOrders(); track o.id) {
                <option [value]="o.id">Table {{ o.tableNumber }} · #{{ o.id.slice(-6) }} · {{ store.orderTotal(o) | currency:'KES ':'symbol':'1.0-0' }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="pay-mode">Bill mode</label>
            <select id="pay-mode" [(ngModel)]="mode" (ngModelChange)="onModeChange()">
              <option value="whole">Whole bill (one payment)</option>
              <option value="equal">Split equally (by party size)</option>
              <option value="per-contribution">Split by contribution</option>
            </select>
          </div>
          <div class="field">
            <label for="pay-method">Default method</label>
            <select id="pay-method" [(ngModel)]="method">
              @for (m of methods; track m.value) {
                <option [value]="m.value" [disabled]="m.disabled">{{ m.label }}</option>
              }
            </select>
          </div>
        </div>

        @if (selectedOrder(); as o) {
          <div class="notice" style="margin-top:14px;">
            <strong>Table {{ o.tableNumber }}</strong> ({{ o.customerName || 'Walk-in' }}, party of {{ o.partySize }}) ·
            Total <strong>{{ store.orderTotal(o) | currency:'KES ':'symbol':'1.0-0' }}</strong>
          </div>

          @if (mode === 'per-contribution') {
            <div style="margin-top:14px;" class="stack">
              <div class="row" style="justify-content:space-between;">
                <span class="muted">Define each person's contribution and method.</span>
                <button class="btn secondary sm" type="button" (click)="addContribution()">Add person</button>
              </div>
              @for (c of contributions; track $index; let i = $index) {
                <div class="row" style="align-items:flex-end;">
                  <div class="field" style="flex:2; min-width:140px;"><label [attr.for]="'payer-'+i">Payer</label><input [attr.id]="'payer-'+i" [(ngModel)]="c.payerLabel" placeholder="Name / Person {{ i + 1 }}" /></div>
                  <div class="field" style="flex:1; min-width:120px;"><label [attr.for]="'amt-'+i">Amount (KES)</label><input [attr.id]="'amt-'+i" type="number" min="0" [(ngModel)]="c.amount" /></div>
                  <div class="field" style="flex:1; min-width:160px;">
                    <label [attr.for]="'method-'+i">Method</label>
                    <select [attr.id]="'method-'+i" [(ngModel)]="c.method">
                      @for (m of methods; track m.value) { <option [value]="m.value" [disabled]="m.disabled">{{ m.label }}</option> }
                    </select>
                  </div>
                  <button class="btn danger sm" type="button" (click)="removeContribution(i)" [disabled]="contributions.length === 1">Remove</button>
                </div>
              }
              <div class="row" style="justify-content:space-between;">
                <span class="muted">Allocated: <strong class="mono">{{ contributionTotal() | currency:'KES ':'symbol':'1.0-0' }}</strong></span>
                <span class="muted">Remaining: <strong class="mono">{{ (store.orderTotal(o) - contributionTotal()) | currency:'KES ':'symbol':'1.0-0' }}</strong></span>
              </div>
            </div>
          }

          <div class="notice" style="margin-top:14px;">
            Card, M-Pesa and Bank integrations are <strong>coming soon</strong>. You can record them now; actual API processing is not enabled yet.
          </div>

          @if (error()) { <div class="notice" style="margin-top:10px;background:#fdeceb;border-color:#f2d3ce;color:#8a2f24;">{{ error() }}</div> }
          <div class="row" style="margin-top:14px;">
            <button class="btn" type="button" (click)="createPayment()" [disabled]="!selectedOrder()">Create payment</button>
          </div>
        }
      </div>

      <div class="card">
        <div class="card-title">Payments & reconciliation</div>
        @if (store.payments().length === 0) {
          <div class="empty">No payments yet.</div>
        } @else {
          <div class="stack">
            @for (p of store.payments(); track p.id) {
              <div class="card" style="padding:14px; background:#fbfcfa;">
                <div class="row" style="justify-content:space-between; align-items:flex-start;">
                  <div>
                    <div><strong>Order #{{ p.orderId.slice(-6) }}</strong> <span class="muted">· {{ p.mode }}</span></div>
                    <div class="muted">{{ p.createdAt | date:'short' }} · Total {{ p.total | currency:'KES ':'symbol':'1.0-0' }}</div>
                  </div>
                  <div class="row">
                    <span class="badge" [class]="paymentStatus(p)">{{ paymentStatus(p) }}</span>
                    <button class="btn secondary sm" type="button" (click)="printReceipt(p, 'one')">Receipt (one)</button>
                    <button class="btn secondary sm" type="button" (click)="printReceipt(p, 'separate')" [disabled]="p.parts.length < 2">Receipt (separate)</button>
                  </div>
                </div>
                <table style="margin-top:10px;">
                  <thead><tr><th>Payer</th><th>Method</th><th class="right">Amount</th><th>Status</th><th>Reference</th><th>Action</th></tr></thead>
                  <tbody>
                    @for (part of p.parts; track part.id) {
                      <tr>
                        <td>{{ part.payerLabel }}</td>
                        <td>{{ labelFor(part.method) }}</td>
                        <td class="right mono">{{ part.amount | currency:'KES ':'symbol':'1.0-0' }}</td>
                        <td><span class="badge" [class]="part.status">{{ part.status }}</span></td>
                        <td>
                          @if (part.status === 'pending') {
                            <input [attr.id]="'ref-'+part.id" [attr.aria-label]="'Reference for ' + part.payerLabel" [(ngModel)]="refs[part.id]" placeholder="ref / note" style="width:140px; padding:6px 8px; border-radius:8px; border:1px solid #d5ddd0;" />
                          } @else {
                            <span class="muted">{{ part.reference || '-' }}</span>
                          }
                        </td>
                        <td>
                          @if (part.status === 'pending') {
                            <button class="btn sm" type="button" (click)="markPaid(p.id, part.id)">Mark paid</button>
                          } @else {
                            <span class="muted">-</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
                <div class="row" style="justify-content:space-between; margin-top:10px;">
                  <span class="muted">Paid: <strong class="mono">{{ paidAmount(p) | currency:'KES ':'symbol':'1.0-0' }}</strong> / {{ p.total | currency:'KES ':'symbol':'1.0-0' }}</span>
                  <button class="btn secondary sm" type="button" (click)="reconcile(p.id)" [disabled]="!canReconcile(p)">Reconcile</button>
                </div>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class PaymentsComponent {
  readonly store = inject(StoreService);
  readonly route = inject(ActivatedRoute);

  selectedOrderId = '';
  mode: 'whole' | 'equal' | 'per-contribution' = 'whole';
  method: PaymentMethod = 'cash';
  contributions: { payerLabel: string; amount: number; method: PaymentMethod }[] = [{ payerLabel: 'Person 1', amount: 0, method: 'cash' }];
  error = signal('');
  refs: Record<string, string> = {};

  readonly methods: { value: PaymentMethod; label: string; disabled: boolean }[] = [
    { value: 'cash', label: 'Cash', disabled: false },
    { value: 'card', label: 'Card (coming soon)', disabled: false },
    { value: 'mpesa', label: 'M-Pesa (coming soon)', disabled: false },
    { value: 'bank', label: 'Bank transfer (coming soon)', disabled: false },
  ];

  constructor() {
    const orderId = this.route.snapshot.queryParamMap.get('orderId');
    if (orderId) this.selectedOrderId = orderId;
  }

  readonly payableOrders = computed(() =>
    this.store.orders().filter((o) => o.status !== 'cancelled')
  );

  selectedOrder(): Order | undefined {
    return this.store.orders().find((o) => o.id === this.selectedOrderId);
  }

  onOrderChange() { this.onModeChange(); this.error.set(''); }

  onModeChange() {
    const o = this.selectedOrder();
    if (this.mode === 'per-contribution' && o) {
      const count = Math.max(1, o.partySize);
      const base = Math.floor((this.store.orderTotal(o) / count) * 100) / 100;
      let remaining = this.store.orderTotal(o);
      this.contributions = Array.from({ length: count }, (_, i) => {
        const amount = i === count - 1 ? Math.round(remaining * 100) / 100 : base;
        remaining -= amount;
        return { payerLabel: `Person ${i + 1}`, amount, method: this.method };
      });
    }
  }

  addContribution() {
    this.contributions = [...this.contributions, { payerLabel: `Person ${this.contributions.length + 1}`, amount: 0, method: this.method }];
  }
  removeContribution(i: number) {
    this.contributions = this.contributions.filter((_, idx) => idx !== i);
  }
  contributionTotal(): number {
    return Math.round(this.contributions.reduce((s, c) => s + (Number(c.amount) || 0), 0) * 100) / 100;
  }

  createPayment() {
    this.error.set('');
    const o = this.selectedOrder();
    if (!o) { this.error.set('Select an order.'); return; }
    if (this.mode === 'per-contribution') {
      const total = this.store.orderTotal(o);
      if (this.contributions.length === 0) { this.error.set('Add at least one contribution.'); return; }
      if (Math.abs(this.contributionTotal() - total) > 0.01) { this.error.set('Contributions must add up to the order total.'); return; }
      if (this.contributions.some((c) => (Number(c.amount) || 0) <= 0)) { this.error.set('Each contribution must be greater than 0.'); return; }
    }
    this.store.createPayment({
      order: o,
      mode: this.mode,
      method: this.method,
      contributions: this.contributions.map((c) => ({ ...c, amount: Number(c.amount) || 0 })),
    });
    if (o.status === 'served') this.store.updateOrderStatus(o.id, 'completed', o.etaMinutes);
  }

  markPaid(paymentId: string, partId: string) {
    const ref = (this.refs[partId] || '').trim() || `CASH-${Date.now().toString(36).toUpperCase()}`;
    this.store.markPartPaid(paymentId, partId, ref);
  }

  reconcile(paymentId: string) { this.store.reconcilePayment(paymentId); }

  canReconcile(p: Payment): boolean {
    return p.parts.length > 0 && p.parts.every((x) => x.status === 'paid');
  }
  paidAmount(p: Payment): number {
    return p.parts.filter((x) => x.status === 'paid' || x.status === 'reconciled').reduce((s, x) => s + x.amount, 0);
  }
  paymentStatus(p: Payment): string {
    if (p.parts.length && p.parts.every((x) => x.status === 'reconciled')) return 'reconciled';
    if (p.parts.length && p.parts.every((x) => x.status === 'paid' || x.status === 'reconciled')) return 'paid';
    if (p.parts.some((x) => x.status === 'paid')) return 'pending';
    return 'pending';
  }

  labelFor(m: PaymentMethod): string {
    return this.methods.find((x) => x.value === m)?.label.replace(' (coming soon)', '') ?? m;
  }

  printReceipt(payment: Payment, mode: 'one' | 'separate') {
    const order = this.store.getOrder(payment.orderId);
    const win = window.open('', '_blank', 'width=720,height=800');
    if (!win) return;
    const parts = payment.parts;
    const sections = mode === 'separate' && parts.length > 1
      ? parts.map((part) => this.receiptHtml(payment, order, [part], `Receipt (Split) - ${part.payerLabel}`))
      : [this.receiptHtml(payment, order, parts, 'Receipt')];
    win.document.write(`<!doctype html><html><head><title>Receipt</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#1f2a1f;}
      .rcpt{max-width:520px;margin:0 auto 28px auto;border:1px solid #ddd;border-radius:12px;padding:20px;}
      h1{margin:0;font-size:22px;color:#18321f;} h2{margin:4px 0 0 0;font-size:14px;color:#666;font-weight:normal;}
      table{width:100%;border-collapse:collapse;margin-top:14px;} th,td{padding:8px 4px;border-bottom:1px solid #eee;text-align:left;font-size:13px;}
      .right{text-align:right;} .total{font-weight:700;font-size:15px;} .muted{color:#666;font-size:12px;margin-top:10px;}
      .foot{margin-top:16px;font-size:12px;color:#666;} @media print{.rcpt{page-break-inside:avoid;}}
    </style></head><body>${sections.join('')}<script>window.print()</script></body></html>`);
    win.document.close();
  }

  private receiptHtml(payment: Payment, order: Order | undefined, parts: Payment['parts'], title: string): string {
    const rows = (order?.items ?? []).map((i) => `<tr><td>${i.quantity} x ${i.name}</td><td class="right">KES ${(i.price * i.quantity).toLocaleString()}</td></tr>`).join('');
    const total = parts.reduce((s, p) => s + p.amount, 0);
    const partRows = parts.map((p) => `<tr><td>${p.payerLabel} (${this.labelFor(p.method)})</td><td class="right">${p.status}</td><td class="right">KES ${p.amount.toLocaleString()}</td></tr>`).join('');
    return `<div class="rcpt">
      <h1>Kwa Mathe</h1><h2>${title}</h2>
      <div class="muted">Order #${payment.orderId.slice(-6)} · Table ${order?.tableNumber ?? '-'} · ${new Date(payment.createdAt).toLocaleString()}</div>
      <div class="muted">Customer: ${order?.customerName || 'Walk-in'} ${order?.customerPhone ? '(' + order.customerPhone + ')' : ''}</div>
      <table><thead><tr><th>Item</th><th class="right">Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="2">Order items unavailable</td></tr>'}</tbody></table>
      <table><thead><tr><th>Payment</th><th class="right">Status</th><th class="right">Amount</th></tr></thead><tbody>${partRows}</tbody>
      <tfoot><tr><td colspan="2" class="total">Total</td><td class="right total">KES ${total.toLocaleString()}</td></tr></tfoot></table>
      <div class="foot">Thank you for dining with us.</div>
    </div>`;
  }
}
