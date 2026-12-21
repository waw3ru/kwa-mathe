import { CurrencyPipe, DatePipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import type { Order, Payment, PaymentMethod } from '../../../common';
import {
  AuthService,
  DataService,
  NotifyService,
  ThemeService,
} from '../../services';
import { PaginationComponent } from '../../ui/pagination.component';
import { SearchSelectComponent } from '../../ui/search-select.component';

@Component({
  selector: 'mathe-payments',
  standalone: true,
  imports: [
    FormsModule,
    CurrencyPipe,
    DatePipe,
    PaginationComponent,
    SearchSelectComponent,
  ],
  template: `
    <div class="space-y-4">
      <div>
        <p
          class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
        >
          Billing
        </p>
        <h1 class="ui-page-title mt-1 text-2xl font-bold">Payments</h1>
        <p class="ui-page-subtitle mt-1 text-sm">
          Collect, split, reconcile, and issue receipts.
        </p>
      </div>

      <div class="ui-card p-4 space-y-4">
        <div class="text-sm font-semibold">Create payment</div>
        <div>
          <label class="ui-label" for="pay-order">Order</label>
          <mathe-search-select
            [options]="orderOptions()"
            [ngModel]="selectedOrderId"
            (ngModelChange)="selectedOrderId = $event; onOrderChange()"
            placeholder="Select order"
            searchPlaceholder="Search orders…"
          />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="ui-label" for="pay-mode">Bill mode</label>
            <mathe-search-select
              [options]="modeOptions"
              [ngModel]="mode"
              (ngModelChange)="setMode($event)"
              placeholder="Bill mode"
            />
          </div>
          <div>
            <label class="ui-label" for="pay-method">Method</label>
            <mathe-search-select
              [options]="methods"
              [ngModel]="method"
              (ngModelChange)="setMethod($event)"
              placeholder="Payment method"
            />
          </div>
        </div>

        @if (selectedOrder(); as o) {
          <div class="rounded-xl bg-[hsl(var(--muted))] px-3 py-3 text-sm">
            <div class="font-medium">
              Table {{ o.tableNumber }} · {{ o.customerName || 'Walk-in' }}
            </div>
            <div class="mt-1 text-[hsl(var(--muted-foreground))]">
              Party of {{ o.partySize }} · Total
              <span class="font-semibold text-[hsl(var(--foreground))]">{{
                data.orderTotal(o) | currency: 'KES ' : 'symbol' : '1.0-0'
              }}</span>
            </div>
          </div>

          @if (mode === 'per-contribution') {
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs text-[hsl(var(--muted-foreground))]"
                  >Split by contribution</span
                >
                <button
                  class="ui-btn-secondary !px-3 !py-1.5 text-xs"
                  type="button"
                  (click)="addContribution()"
                >
                  Add person
                </button>
              </div>
              @for (c of contributions; track $index; let i = $index) {
                <div class="rounded-xl border p-3 space-y-2">
                  <div class="flex items-center justify-between">
                    <span
                      class="text-xs font-semibold text-[hsl(var(--muted-foreground))]"
                      >Person {{ i + 1 }}</span
                    >
                    <button
                      class="text-xs font-semibold text-red-600"
                      type="button"
                      (click)="removeContribution(i)"
                      [disabled]="contributions.length === 1"
                    >
                      Remove
                    </button>
                  </div>
                  <div>
                    <label class="ui-label" [attr.for]="'payer-' + i"
                      >Payer</label
                    >
                    <input
                      class="ui-input"
                      [attr.id]="'payer-' + i"
                      [(ngModel)]="c.payerLabel"
                      placeholder="Name"
                    />
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="ui-label" [attr.for]="'amt-' + i"
                        >Amount (KES)</label
                      >
                      <input
                        class="ui-input"
                        [attr.id]="'amt-' + i"
                        type="number"
                        min="0"
                        [(ngModel)]="c.amount"
                      />
                    </div>
                    <div>
                      <label class="ui-label" [attr.for]="'method-' + i"
                        >Method</label
                      >
                      <mathe-search-select
                        [options]="methods"
                        [ngModel]="c.method"
                        (ngModelChange)="setContributionMethod(c, $event)"
                        placeholder="Method"
                      />
                    </div>
                  </div>
                </div>
              }
              <div
                class="flex justify-between text-xs text-[hsl(var(--muted-foreground))]"
              >
                <span
                  >Allocated:
                  <strong class="text-[hsl(var(--foreground))]">{{
                    contributionTotal() | currency: 'KES ' : 'symbol' : '1.0-0'
                  }}</strong></span
                >
                <span
                  >Remaining:
                  <strong class="text-[hsl(var(--foreground))]">{{
                    data.orderTotal(o) - contributionTotal()
                      | currency: 'KES ' : 'symbol' : '1.0-0'
                  }}</strong></span
                >
              </div>
            </div>
          }

          <div
            class="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
          >
            Card, M-Pesa and Bank integrations are <strong>coming soon</strong>.
            You can record them now; actual API processing is not enabled.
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
            (click)="createPayment()"
            [disabled]="saving()"
          >
            {{ saving() ? 'Creating…' : 'Create payment' }}
          </button>
        }
      </div>

      <div class="space-y-3">
        <h2 class="ui-section-title text-sm font-semibold">
          Payments &amp; reconciliation
        </h2>
        @if (visiblePayments().length === 0) {
          <div
            class="ui-card p-6 text-center text-sm text-[hsl(var(--muted-foreground))]"
          >
            No payments yet.
          </div>
        } @else {
          @for (p of pagedPayments(); track p.id) {
            <div class="ui-card p-4 space-y-3">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="font-semibold">
                    Order #{{ p.orderId.slice(-6) }}
                  </div>
                  <div class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                    {{ p.mode }} · {{ p.createdAt | date: 'short' }}
                  </div>
                </div>
                <span class="ui-badge" [class]="paymentStatus(p)">{{
                  paymentStatus(p)
                }}</span>
              </div>
              <div class="space-y-2">
                @for (part of p.parts; track part.id) {
                  <div class="rounded-xl bg-[hsl(var(--muted))] px-3 py-3">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <div class="text-sm font-medium">
                          {{ part.payerLabel }}
                        </div>
                        <div
                          class="text-xs text-[hsl(var(--muted-foreground))]"
                        >
                          {{ labelFor(part.method) }}
                        </div>
                      </div>
                      <div class="text-right">
                        <div class="text-sm font-semibold">
                          {{
                            part.amount | currency: 'KES ' : 'symbol' : '1.0-0'
                          }}
                        </div>
                        <span class="ui-badge mt-1" [class]="part.status">{{
                          part.status
                        }}</span>
                      </div>
                    </div>
                    @if (part.status === 'pending') {
                      <div class="mt-2 flex gap-2">
                        <input
                          class="ui-input !py-2"
                          [attr.id]="'ref-' + part.id"
                          [attr.aria-label]="'Reference for ' + part.payerLabel"
                          [(ngModel)]="refs[part.id]"
                          placeholder="Ref / note"
                        />
                        <button
                          class="ui-btn !px-3 !py-2 text-xs shrink-0"
                          type="button"
                          (click)="markPaid(p.id, part.id)"
                        >
                          Mark paid
                        </button>
                      </div>
                    } @else {
                      <div
                        class="mt-2 text-xs text-[hsl(var(--muted-foreground))]"
                      >
                        Ref: {{ part.reference || '-' }}
                      </div>
                    }
                  </div>
                }
              </div>
              <div class="flex items-center justify-between gap-2 text-sm">
                <span class="text-[hsl(var(--muted-foreground))]"
                  >Paid
                  <strong class="text-[hsl(var(--foreground))]">{{
                    paidAmount(p) | currency: 'KES ' : 'symbol' : '1.0-0'
                  }}</strong>
                  / {{ p.total | currency: 'KES ' : 'symbol' : '1.0-0' }}</span
                >
                <button
                  class="ui-btn-secondary !px-3 !py-2 text-xs"
                  type="button"
                  (click)="reconcile(p.id)"
                  [disabled]="!canReconcile(p)"
                >
                  Reconcile
                </button>
              </div>
              <div class="flex gap-2">
                <button
                  class="ui-btn-secondary flex-1 !py-2 text-xs"
                  type="button"
                  (click)="printReceipt(p, 'one')"
                >
                  Receipt (one)
                </button>
                <button
                  class="ui-btn-secondary flex-1 !py-2 text-xs"
                  type="button"
                  (click)="printReceipt(p, 'separate')"
                  [disabled]="p.parts.length < 2"
                >
                  Receipt (separate)
                </button>
              </div>
            </div>
          }
          <mathe-pagination
            [page]="page()"
            [total]="visiblePayments().length"
            [pageSize]="pageSize"
            (pageChange)="page.set($event)"
          />
        }
      </div>
    </div>
  `,
})
export class PaymentsComponent implements OnDestroy {
  readonly data = inject(DataService);
  readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly notify = inject(NotifyService);

  readonly orders = toSignal(this.data.orders$, {
    initialValue: this.data.orders,
  });
  readonly payments = toSignal(this.data.payments$, {
    initialValue: this.data.payments,
  });
  readonly isOwner = toSignal(this.auth.isOwner$, {
    initialValue: this.auth.isOwner,
  });

  readonly page = signal(1);
  readonly pageSize = 5;
  readonly modeOptions = [
    { value: 'whole', label: 'Whole bill' },
    { value: 'equal', label: 'Split equally' },
    { value: 'per-contribution', label: 'By contribution' },
  ];

  selectedOrderId = '';
  mode: 'whole' | 'equal' | 'per-contribution' = 'whole';
  method: PaymentMethod = 'cash';
  contributions: {
    payerLabel: string;
    amount: number;
    method: PaymentMethod;
  }[] = [{ payerLabel: 'Person 1', amount: 0, method: 'cash' }];
  readonly error = signal('');
  readonly saving = signal(false);
  refs: Record<string, string> = {};

  readonly methods: { value: PaymentMethod; label: string }[] = [
    { value: 'cash', label: 'Cash' },
    { value: 'card', label: 'Card (coming soon)' },
    { value: 'mpesa', label: 'M-Pesa (coming soon)' },
    { value: 'bank', label: 'Bank transfer (coming soon)' },
  ];

  constructor() {
    const orderId = this.route.snapshot.queryParamMap.get('orderId');
    if (orderId) this.selectedOrderId = orderId;
  }

  ngOnDestroy() {
    this.data.ngOnDestroy();
    this.auth.ngOnDestroy();
  }

  readonly visibleOrders = computed(() => {
    if (this.isOwner()) return this.orders();
    const me = (this.auth.displayName || '').trim().toLowerCase();
    return this.orders().filter((o) => {
      const owner = (o.waiterName || '').trim().toLowerCase();
      return !owner || owner === 'online' || owner === me;
    });
  });

  readonly visiblePayments = computed(() => {
    if (this.isOwner()) return this.payments();
    const allowedIds = new Set(this.visibleOrders().map((o) => o.id));
    return this.payments().filter((p) => allowedIds.has(p.orderId));
  });

  readonly payableOrders = computed(() =>
    this.visibleOrders().filter((o) => o.status !== 'cancelled')
  );
  readonly orderOptions = computed(() =>
    this.payableOrders().map((o) => ({
      value: o.id,
      label: `Table ${o.tableNumber} · #${o.id.slice(-6)}`,
      hint: `KES ${this.data.orderTotal(o).toLocaleString()}`,
    }))
  );
  readonly pagedPayments = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.visiblePayments().slice(start, start + this.pageSize);
  });
  selectedOrder(): Order | undefined {
    return this.orders().find((o) => o.id === this.selectedOrderId);
  }
  onOrderChange() {
    this.onModeChange();
    this.error.set('');
  }

  setMode(value: string) {
    if (
      value === 'whole' ||
      value === 'equal' ||
      value === 'per-contribution'
    ) {
      this.mode = value;
      this.onModeChange();
    }
  }

  setMethod(value: string) {
    if (
      value === 'cash' ||
      value === 'card' ||
      value === 'mpesa' ||
      value === 'bank'
    ) {
      this.method = value;
    }
  }

  setContributionMethod(
    contribution: { method: PaymentMethod },
    value: string
  ) {
    if (
      value === 'cash' ||
      value === 'card' ||
      value === 'mpesa' ||
      value === 'bank'
    ) {
      contribution.method = value;
    }
  }

  onModeChange() {
    const o = this.selectedOrder();
    if (this.mode === 'per-contribution' && o) {
      const count = Math.max(1, o.partySize);
      const base = Math.floor((this.data.orderTotal(o) / count) * 100) / 100;
      let remaining = this.data.orderTotal(o);
      this.contributions = Array.from({ length: count }, (_, i) => {
        const amount =
          i === count - 1 ? Math.round(remaining * 100) / 100 : base;
        remaining -= amount;
        return { payerLabel: `Person ${i + 1}`, amount, method: this.method };
      });
    }
  }

  addContribution() {
    this.contributions = [
      ...this.contributions,
      {
        payerLabel: `Person ${this.contributions.length + 1}`,
        amount: 0,
        method: this.method,
      },
    ];
  }
  removeContribution(i: number) {
    this.contributions = this.contributions.filter((_, idx) => idx !== i);
  }
  contributionTotal(): number {
    return (
      Math.round(
        this.contributions.reduce((s, c) => s + (Number(c.amount) || 0), 0) *
          100
      ) / 100
    );
  }

  async createPayment() {
    this.error.set('');
    const o = this.selectedOrder();
    if (!o) {
      this.error.set('Select an order.');
      return;
    }
    if (this.mode === 'per-contribution') {
      const total = this.data.orderTotal(o);
      if (this.contributions.length === 0) {
        this.error.set('Add at least one contribution.');
        return;
      }
      if (Math.abs(this.contributionTotal() - total) > 0.01) {
        this.error.set('Contributions must add up to the order total.');
        return;
      }
      if (this.contributions.some((c) => (Number(c.amount) || 0) <= 0)) {
        this.error.set('Each contribution must be greater than 0.');
        return;
      }
    }
    this.saving.set(true);
    try {
      await this.data.createPayment({
        order: o,
        mode: this.mode,
        method: this.method,
        contributions: this.contributions.map((c) => ({
          ...c,
          amount: Number(c.amount) || 0,
        })),
      });
      this.notify.success('Payment created.');
    } catch (e: unknown) {
      this.error.set(
        e instanceof Error ? e.message : 'Could not create payment.'
      );
    } finally {
      this.saving.set(false);
    }
  }

  async markPaid(paymentId: string, partId: string) {
    const ref =
      (this.refs[partId] || '').trim() ||
      `CASH-${Date.now().toString(36).toUpperCase()}`;
    await this.data.markPartPaid(paymentId, partId, ref);
    this.notify.success('Payment marked as paid.');
  }
  async reconcile(paymentId: string) {
    await this.data.reconcilePayment(paymentId);
    this.notify.success('Payment reconciled.');
  }

  canReconcile(p: Payment): boolean {
    return p.parts.length > 0 && p.parts.every((x) => x.status === 'paid');
  }
  paidAmount(p: Payment): number {
    return p.parts
      .filter((x) => x.status === 'paid' || x.status === 'reconciled')
      .reduce((s, x) => s + x.amount, 0);
  }
  paymentStatus(p: Payment): string {
    if (p.parts.length && p.parts.every((x) => x.status === 'reconciled'))
      return 'reconciled';
    if (
      p.parts.length &&
      p.parts.every((x) => x.status === 'paid' || x.status === 'reconciled')
    )
      return 'paid';
    return 'pending';
  }
  labelFor(m: PaymentMethod): string {
    return (
      this.methods
        .find((x) => x.value === m)
        ?.label.replace(' (coming soon)', '') ?? m
    );
  }

  private escapeHtml(value: unknown): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  printReceipt(payment: Payment, mode: 'one' | 'separate') {
    const order = this.data.getOrder(payment.orderId);
    const win = window.open('', '_blank', 'width=720,height=800');
    if (!win) return;
    const parts = payment.parts;
    const sections =
      mode === 'separate' && parts.length > 1
        ? parts.map((part) =>
            this.receiptHtml(
              payment,
              order,
              [part],
              `Receipt (Split) - ${part.payerLabel}`
            )
          )
        : [this.receiptHtml(payment, order, parts, 'Receipt')];
    const closeScript = '<' + '/script>';
    win.document.write(`<!doctype html><html><head><title>Receipt</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#1f2a1f;} .rcpt{max-width:520px;margin:0 auto 28px auto;border:1px solid #ddd;border-radius:12px;padding:20px;}
      h1{margin:0;font-size:22px;color:#18321f;} h2{margin:4px 0 0 0;font-size:14px;color:#666;font-weight:normal;}
      table{width:100%;border-collapse:collapse;margin-top:14px;} th,td{padding:8px 4px;border-bottom:1px solid #eee;text-align:left;font-size:13px;}
      .right{text-align:right;} .total{font-weight:700;font-size:15px;} .muted{color:#666;font-size:12px;margin-top:10px;}
      .foot{margin-top:16px;font-size:12px;color:#666;} @media print{.rcpt{page-break-inside:avoid;}}
    </style></head><body>${sections.join('')}<script>window.print()${closeScript}</body></html>`);
    win.document.close();
  }
  private receiptHtml(
    payment: Payment,
    order: Order | undefined,
    parts: Payment['parts'],
    title: string
  ): string {
    const esc = (value: unknown) => this.escapeHtml(value);
    const rows = (order?.items ?? [])
      .map(
        (i) =>
          `<tr><td>${esc(i.quantity)} x ${esc(i.name)}</td><td class="right">KES ${esc((i.price * i.quantity).toLocaleString())}</td></tr>`
      )
      .join('');
    const total = parts.reduce((s, p) => s + p.amount, 0);
    const partRows = parts
      .map(
        (p) =>
          `<tr><td>${esc(p.payerLabel)} (${esc(this.labelFor(p.method))})</td><td class="right">${esc(p.status)}</td><td class="right">KES ${esc(p.amount.toLocaleString())}</td></tr>`
      )
      .join('');
    return `<div class="rcpt"><h1>${esc(this.theme.current.brandName)}</h1><h2>${esc(title)}</h2>
      <div class="muted">Order #${esc(payment.orderId.slice(-6))} · Table ${esc(order?.tableNumber ?? '-')} · ${esc(new Date(payment.createdAt).toLocaleString())}</div>
      <div class="muted">Customer: ${esc(order?.customerName || 'Walk-in')} ${order?.customerPhone ? '(' + esc(order.customerPhone) + ')' : ''}</div>
      <table><thead><tr><th>Item</th><th class="right">Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="2">Order items unavailable</td></tr>'}</tbody></table>
      <table><thead><tr><th>Payment</th><th class="right">Status</th><th class="right">Amount</th></tr></thead><tbody>${partRows}</tbody>
      <tfoot><tr><td colspan="2" class="total">Total</td><td class="right total">KES ${esc(total.toLocaleString())}</td></tr></tfoot></table>
      <div class="foot">Thank you for dining with us.</div></div>`;
  }
}
