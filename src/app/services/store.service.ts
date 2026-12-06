import { computed, Injectable, signal } from '@angular/core';
import { createStore } from 'tinybase';

import type {
  Feedback,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  Payment,
  PaymentMethod,
  PaymentPart,
  StaffMember,
} from '../../common';

const KEY = 'kwa-mathe-store-v1';

function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const seedMenu: MenuItem[] = [
  { id: 'm1', name: 'Ugali & Sukuma', description: 'Classic greens with ugali', category: 'Mains', price: 250, available: true, chefName: 'Chef Amina' },
  { id: 'm2', name: 'Nyama Choma', description: 'Grilled goat, 300g', category: 'Mains', price: 650, available: true, chefName: 'Chef Amina' },
  { id: 'm3', name: 'Pilau', description: 'Spiced rice with beef', category: 'Mains', price: 450, available: true, chefName: 'Chef Omar' },
  { id: 'm4', name: 'Chips Masala', description: 'Crispy fries in masala sauce', category: 'Snacks', price: 300, available: true, chefName: 'Chef Omar' },
  { id: 'm5', name: 'Samosa (2pc)', description: 'Beef samosas', category: 'Snacks', price: 150, available: true, chefName: 'Chef Omar' },
  { id: 'm6', name: 'Fresh Juice', description: 'Passion or mango', category: 'Drinks', price: 200, available: true, chefName: 'Chef Amina' },
  { id: 'm7', name: 'Chai', description: 'Kenyan spiced tea', category: 'Drinks', price: 100, available: true, chefName: 'Chef Amina' },
];

const seedStaff: StaffMember[] = [
  { id: 's1', name: 'Amina', role: 'chef' },
  { id: 's2', name: 'Omar', role: 'chef' },
  { id: 's3', name: 'John', role: 'waiter' },
  { id: 's4', name: 'Mary', role: 'waiter' },
  { id: 's5', name: 'Owner', role: 'owner' },
];

@Injectable({ providedIn: 'root' })
export class StoreService {
  readonly store = createStore();
  readonly tick = signal(0);

  readonly menu = computed(() => {
    this.tick();
    return this.tableValues<MenuItem>('menu').sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  });
  readonly availableMenu = computed(() => this.menu().filter((m) => m.available));
  readonly orders = computed(() => {
    this.tick();
    return this.tableValues<Order>('orders').sort((a, b) => b.createdAt - a.createdAt);
  });
  readonly payments = computed(() => {
    this.tick();
    return this.tableValues<Payment>('payments').sort((a, b) => b.createdAt - a.createdAt);
  });
  readonly feedback = computed(() => {
    this.tick();
    return this.tableValues<Feedback>('feedback').sort((a, b) => b.createdAt - a.createdAt);
  });
  readonly staff = computed(() => {
    this.tick();
    return this.tableValues<StaffMember>('staff');
  });
  readonly waiters = computed(() => this.staff().filter((s) => s.role === 'waiter'));
  readonly chefs = computed(() => this.staff().filter((s) => s.role === 'chef'));

  constructor() {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      try {
        this.store.setJson(saved);
      } catch {
        this.seed();
      }
    } else {
      this.seed();
    }
    this.store.addTablesListener(() => {
      localStorage.setItem(KEY, this.store.getJson());
      this.tick.update((v) => v + 1);
    });
  }

  private seed() {
    this.store.setTables({
      menu: Object.fromEntries(seedMenu.map((m) => [m.id, { ...m }])),
      orders: {},
      payments: {},
      feedback: {},
      staff: Object.fromEntries(seedStaff.map((s) => [s.id, { ...s }])),
    });
    localStorage.setItem(KEY, this.store.getJson());
  }

  private tableValues<T>(tableId: string): T[] {
    return Object.values(this.store.getTable(tableId)) as unknown as T[];
  }

  // Menu
  addMenuItem(item: Omit<MenuItem, 'id'>) {
    const menuItem: MenuItem = { ...item, id: id('menu') };
    this.store.setRow('menu', menuItem.id, { ...menuItem });
    return menuItem;
  }
  updateMenuItem(itemId: string, changes: Partial<MenuItem>) {
    const row = this.store.getRow('menu', itemId);
    if (!row) return;
    this.store.setRow('menu', itemId, { ...row, ...changes, id: itemId });
  }
  toggleAvailability(itemId: string) {
    const row = this.store.getRow('menu', itemId) as unknown as MenuItem | undefined;
    if (!row) return;
    this.store.setCell('menu', itemId, 'available', !row.available);
  }
  removeMenuItem(itemId: string) {
    this.store.delRow('menu', itemId);
  }

  // Orders
  createOrder(input: {
    tableNumber: string;
    customerName: string;
    customerPhone: string;
    partySize: number;
    waiterName: string;
    notes: string;
    items: OrderItem[];
  }) {
    const now = Date.now();
    const chefs = Array.from(new Set(input.items.map((i) => i.chefName)));
    const order: Order = {
      id: id('ord'),
      tableNumber: input.tableNumber,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      partySize: input.partySize,
      items: input.items,
      status: 'pending',
      etaMinutes: null,
      waiterName: input.waiterName,
      chefName: chefs.join(', '),
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.store.setRow('orders', order.id, this.serialize(order));
    return order;
  }
  updateOrderStatus(orderId: string, status: OrderStatus, etaMinutes: number | null) {
    const row = this.store.getRow('orders', orderId);
    if (!row) return;
    this.store.setRow('orders', orderId, { ...row, status, etaMinutes: etaMinutes ?? 0, etaSet: etaMinutes !== null, updatedAt: Date.now() });
  }
  getOrder(orderId: string): Order | undefined {
    const row = this.store.getRow('orders', orderId);
    if (!row || Object.keys(row).length === 0) return undefined;
    return this.deserializeOrder(row);
  }

  // Payments
  orderTotal(order: Order): number {
    return order.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  }
  createPayment(input: {
    order: Order;
    mode: 'whole' | 'equal' | 'per-contribution';
    method: PaymentMethod;
    contributions?: { payerLabel: string; amount: number; method: PaymentMethod }[];
  }) {
    const total = this.orderTotal(input.order);
    const paymentId = id('pay');
    let parts: PaymentPart[] = [];
    if (input.mode === 'whole') {
      parts = [
        {
          id: id('part'),
          paymentId,
          orderId: input.order.id,
          payerLabel: input.order.customerName || `Table ${input.order.tableNumber}`,
          amount: total,
          method: input.method,
          status: 'pending',
          reference: '',
          createdAt: Date.now(),
        },
      ];
    } else if (input.mode === 'equal') {
      const count = Math.max(1, input.order.partySize);
      const base = Math.floor((total / count) * 100) / 100;
      let remaining = total;
      for (let i = 0; i < count; i++) {
        const amount = i === count - 1 ? Math.round(remaining * 100) / 100 : base;
        remaining -= amount;
        parts.push({
          id: id('part'),
          paymentId,
          orderId: input.order.id,
          payerLabel: `Person ${i + 1}`,
          amount,
          method: input.method,
          status: 'pending',
          reference: '',
          createdAt: Date.now(),
        });
      }
    } else {
      parts = (input.contributions ?? []).map((c) => ({
        id: id('part'),
        paymentId,
        orderId: input.order.id,
        payerLabel: c.payerLabel || 'Guest',
        amount: c.amount,
        method: c.method,
        status: 'pending' as const,
        reference: '',
        createdAt: Date.now(),
      }));
    }
    const payment: Payment = { id: paymentId, orderId: input.order.id, mode: input.mode, total, parts, createdAt: Date.now() };
    this.store.setRow('payments', payment.id, this.serialize(payment));
    return payment;
  }
  markPartPaid(paymentId: string, partId: string, reference: string) {
    const payment = this.getPayment(paymentId);
    if (!payment) return;
    payment.parts = payment.parts.map((p) => (p.id === partId ? { ...p, status: 'paid', reference } : p));
    this.store.setRow('payments', paymentId, this.serialize(payment));
  }
  reconcilePayment(paymentId: string) {
    const payment = this.getPayment(paymentId);
    if (!payment) return;
    const allPaid = payment.parts.length > 0 && payment.parts.every((p) => p.status === 'paid');
    if (!allPaid) return;
    payment.parts = payment.parts.map((p) => ({ ...p, status: 'reconciled' }));
    this.store.setRow('payments', paymentId, this.serialize(payment));
  }
  getPayment(paymentId: string): Payment | undefined {
    const row = this.store.getRow('payments', paymentId);
    if (!row || Object.keys(row).length === 0) return undefined;
    return this.deserialize<Payment>(row);
  }
  paymentsForOrder(orderId: string): Payment[] {
    return this.payments().filter((p) => p.orderId === orderId);
  }

  // Feedback
  addFeedback(input: Omit<Feedback, 'id' | 'createdAt'>) {
    const fb: Feedback = { ...input, id: id('fb'), createdAt: Date.now() };
    this.store.setRow('feedback', fb.id, { ...fb });
    return fb;
  }

  // Staff
  addStaff(name: string, role: StaffMember['role']) {
    const member: StaffMember = { id: id('staff'), name, role };
    this.store.setRow('staff', member.id, { ...member });
  }

  // helpers for complex objects stored in TinyBase
  private serialize<T extends object>(value: T): Record<string, string | number | boolean> {
    const out: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
      else out[k] = JSON.stringify(v ?? null);
    }
    return out;
  }
  private deserialize<T>(row: Record<string, unknown>): T {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      if (typeof v === 'string' && (v.startsWith('[') || v.startsWith('{') || v === 'null')) {
        try { out[k] = JSON.parse(v); continue; } catch { /* fallthrough */ }
      }
      out[k] = v;
    }
    return out as T;
  }
  private deserializeOrder(row: Record<string, unknown>): Order {
    const o = this.deserialize<Order>(row);
    if ((row as Record<string, unknown>)['etaSet'] === false) o.etaMinutes = null;
    return o;
  }

  resetDemo() {
    localStorage.removeItem(KEY);
    this.seed();
    this.tick.update((v) => v + 1);
  }
}
