import { computed, inject, Injectable, signal } from '@angular/core';

import type {
  Feedback,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  Payment,
  PaymentMethod,
  PaymentPart,
} from '../../common';
import { AuthService } from './auth.service';
import { NotifyService } from './notify.service';
import { SupabaseService } from './supabase.service';

interface DbMenuItem {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  available: boolean;
  chef_name: string;
  image_url?: string;
  created_at: string;
}
interface DbOrder {
  id: string;
  table_number: string;
  customer_name: string;
  customer_phone: string;
  party_size: number;
  items: OrderItem[];
  status: OrderStatus;
  eta_minutes: number | null;
  waiter_name: string;
  chef_name: string;
  notes: string;
  created_at: string;
  updated_at: string;
}
interface DbPayment {
  id: string;
  order_id: string;
  mode: 'whole' | 'equal' | 'per-contribution';
  total: number;
  parts: PaymentPart[];
  created_at: string;
}
interface DbFeedback {
  id: string;
  order_id: string;
  food_rating: number;
  service_rating: number;
  chef_name: string;
  waiter_name: string;
  comment: string;
  created_at: string;
}

interface PendingMutation {
  id: string;
  table: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  at: number;
}

const CACHE_KEY = 'km-cache-v1';
const QUEUE_KEY = 'km-queue-v1';

function uid(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

@Injectable({ providedIn: 'root' })
export class DataService {
  readonly menu = signal<MenuItem[]>([]);
  readonly orders = signal<Order[]>([]);
  readonly payments = signal<Payment[]>([]);
  readonly feedback = signal<Feedback[]>([]);
  readonly loading = signal(false);
  readonly online = signal(isOnline());
  readonly pendingCount = signal(0);

  readonly availableMenu = computed(() =>
    this.menu().filter((m) => m.available)
  );
  readonly waiters = signal<{ id: string; name: string; role: 'waiter' }[]>([]); // populated from settings context if needed
  readonly chefs = signal<{ id: string; name: string; role: 'chef' }[]>([]);

  private readonly supa = inject(SupabaseService);
  private readonly notify = inject(NotifyService);
  private readonly auth = inject(AuthService);

  constructor() {
    this.loadCache();
    this.pendingCount.set(this.readQueue().length);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.online.set(true);
        void this.flushQueue();
      });
      window.addEventListener('offline', () => this.online.set(false));
    }
  }

  async refreshAll() {
    this.loading.set(true);
    try {
      if (!isOnline()) {
        this.loadCache();
        return;
      }
      const includeFeedback = this.auth.isOwner();
      const [menuRes, ordersRes, paymentsRes, feedbackRes] = await Promise.all([
        this.supa.client
          .from('menu_items')
          .select('*')
          .order('category')
          .order('name'),
        this.supa.client
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false }),
        this.supa.client
          .from('payments')
          .select('*')
          .order('created_at', { ascending: false }),
        includeFeedback
          ? this.supa.client
              .from('feedback')
              .select('*')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: this.feedback(), error: null }),
      ]);
      if (!menuRes.error && menuRes.data)
        this.menu.set((menuRes.data as DbMenuItem[]).map(this.mapMenu));
      if (!ordersRes.error && ordersRes.data)
        this.orders.set((ordersRes.data as DbOrder[]).map(this.mapOrder));
      if (!paymentsRes.error && paymentsRes.data)
        this.payments.set(
          (paymentsRes.data as DbPayment[]).map(this.mapPayment)
        );
      if (!feedbackRes.error && feedbackRes.data)
        this.feedback.set(
          (feedbackRes.data as DbFeedback[]).map(this.mapFeedback)
        );
      this.saveCache();
      await this.flushQueue();
    } catch {
      this.loadCache();
    } finally {
      this.loading.set(false);
    }
  }

  // Menu
  async addMenuItem(item: Omit<MenuItem, 'id'>) {
    const row = {
      ...this.menuToDb({
        ...item,
        id: crypto.randomUUID ? crypto.randomUUID() : uid('menu'),
      }),
    };
    await this.upsert('menu_items', row);
    await this.refreshAll();
  }
  async updateMenuItem(itemId: string, changes: Partial<MenuItem>) {
    const existing = this.menu().find((m) => m.id === itemId);
    if (!existing) return;
    const merged = { ...existing, ...changes, id: itemId };
    await this.upsert('menu_items', this.menuToDb(merged));
    await this.refreshAll();
  }
  async toggleAvailability(itemId: string) {
    const item = this.menu().find((m) => m.id === itemId);
    if (!item) return;
    await this.updateMenuItem(itemId, { available: !item.available });
  }
  async removeMenuItem(itemId: string) {
    await this.remove('menu_items', itemId);
    await this.refreshAll();
  }

  // Orders
  async createOrder(input: {
    tableNumber: string;
    customerName: string;
    customerPhone: string;
    partySize: number;
    waiterName: string;
    notes: string;
    items: OrderItem[];
  }) {
    const now = new Date().toISOString();
    const chefs = Array.from(new Set(input.items.map((i) => i.chefName))).join(
      ', '
    );
    const row = {
      id: crypto.randomUUID ? crypto.randomUUID() : uid('ord'),
      table_number: input.tableNumber,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      party_size: input.partySize,
      items: input.items,
      status: 'pending' as OrderStatus,
      eta_minutes: null,
      waiter_name: input.waiterName,
      chef_name: chefs,
      notes: input.notes,
      created_at: now,
      updated_at: now,
    };
    await this.upsert('orders', row);
    await this.refreshAll();
  }
  async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    etaMinutes: number | null
  ) {
    const existing = this.orders().find((o) => o.id === orderId);
    if (!existing) return;
    const row = {
      ...this.orderToDb(existing),
      status,
      eta_minutes: etaMinutes,
      updated_at: new Date().toISOString(),
    };
    await this.upsert('orders', row);
    await this.refreshAll();
  }
  getOrder(orderId: string) {
    return this.orders().find((o) => o.id === orderId);
  }
  orderTotal(order: Order): number {
    return order.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  }

  // Payments
  async createPayment(input: {
    order: Order;
    mode: 'whole' | 'equal' | 'per-contribution';
    method: PaymentMethod;
    contributions?: {
      payerLabel: string;
      amount: number;
      method: PaymentMethod;
    }[];
  }) {
    const total = this.orderTotal(input.order);
    const paymentId = crypto.randomUUID ? crypto.randomUUID() : uid('pay');
    let parts: PaymentPart[] = [];
    if (input.mode === 'whole') {
      parts = [
        this.makePart(
          paymentId,
          input.order.id,
          input.order.customerName || `Table ${input.order.tableNumber}`,
          total,
          input.method
        ),
      ];
    } else if (input.mode === 'equal') {
      const count = Math.max(1, input.order.partySize);
      const base = Math.floor((total / count) * 100) / 100;
      let remaining = total;
      for (let i = 0; i < count; i++) {
        const amount =
          i === count - 1 ? Math.round(remaining * 100) / 100 : base;
        remaining -= amount;
        parts.push(
          this.makePart(
            paymentId,
            input.order.id,
            `Person ${i + 1}`,
            amount,
            input.method
          )
        );
      }
    } else {
      parts = (input.contributions ?? []).map((c) =>
        this.makePart(
          paymentId,
          input.order.id,
          c.payerLabel || 'Guest',
          c.amount,
          c.method
        )
      );
    }
    const row = {
      id: paymentId,
      order_id: input.order.id,
      mode: input.mode,
      total,
      parts,
      created_at: new Date().toISOString(),
    };
    await this.upsert('payments', row);
    if (input.order.status === 'served') {
      await this.updateOrderStatus(
        input.order.id,
        'completed',
        input.order.etaMinutes
      );
    } else {
      await this.refreshAll();
    }
  }
  async markPartPaid(paymentId: string, partId: string, reference: string) {
    const p = this.payments().find((x) => x.id === paymentId);
    if (!p) return;
    const parts = p.parts.map((part) =>
      part.id === partId
        ? { ...part, status: 'paid' as const, reference }
        : part
    );
    await this.upsert('payments', this.paymentToDb({ ...p, parts }));
    await this.refreshAll();
  }
  async reconcilePayment(paymentId: string) {
    const p = this.payments().find((x) => x.id === paymentId);
    if (!p) return;
    if (!(p.parts.length > 0 && p.parts.every((x) => x.status === 'paid')))
      return;
    const parts = p.parts.map((part) => ({
      ...part,
      status: 'reconciled' as const,
    }));
    await this.upsert('payments', this.paymentToDb({ ...p, parts }));
    await this.refreshAll();
  }
  paymentsForOrder(orderId: string) {
    return this.payments().filter((p) => p.orderId === orderId);
  }

  // Feedback
  async addFeedback(input: Omit<Feedback, 'id' | 'createdAt'>) {
    const row = {
      id: crypto.randomUUID ? crypto.randomUUID() : uid('fb'),
      order_id: input.orderId,
      food_rating: input.foodRating,
      service_rating: input.serviceRating,
      chef_name: input.chefName,
      waiter_name: input.waiterName,
      comment: input.comment,
      created_at: new Date().toISOString(),
    };
    await this.upsert('feedback', row);
    await this.refreshAll();
  }

  // generic
  private async upsert(table: string, payload: Record<string, unknown>) {
    if (!isOnline()) {
      this.applyLocalUpsert(table, payload);
      this.enqueue({
        id: uid('mut'),
        table,
        op: 'upsert',
        payload,
        at: Date.now(),
      });
      this.notify.info('Saved offline. Will sync when back online.');
      return;
    }
    const { error } = await this.supa.client.from(table).upsert(payload);
    if (error) {
      // fallback to local queue
      this.applyLocalUpsert(table, payload);
      this.enqueue({
        id: uid('mut'),
        table,
        op: 'upsert',
        payload,
        at: Date.now(),
      });
      this.notify.info('Saved locally; sync pending.');
    }
  }
  private async remove(table: string, id: string) {
    if (!isOnline()) {
      this.applyLocalDelete(table, id);
      this.enqueue({
        id: uid('mut'),
        table,
        op: 'delete',
        payload: { id },
        at: Date.now(),
      });
      this.notify.info('Removed offline. Will sync when back online.');
      return;
    }
    const { error } = await this.supa.client.from(table).delete().eq('id', id);
    if (error) {
      this.applyLocalDelete(table, id);
      this.enqueue({
        id: uid('mut'),
        table,
        op: 'delete',
        payload: { id },
        at: Date.now(),
      });
      this.notify.info('Removed locally; sync pending.');
    }
  }

  private async flushQueue() {
    const queue = this.readQueue();
    if (queue.length === 0 || !isOnline()) return;
    const remaining: PendingMutation[] = [];
    for (const m of queue) {
      try {
        if (m.op === 'upsert') {
          const { error } = await this.supa.client
            .from(m.table)
            .upsert(m.payload);
          if (error) remaining.push(m);
        } else {
          const { error } = await this.supa.client
            .from(m.table)
            .delete()
            .eq('id', m.payload['id']);
          if (error) remaining.push(m);
        }
      } catch {
        remaining.push(m);
      }
    }
    this.writeQueue(remaining);
    this.pendingCount.set(remaining.length);
    if (remaining.length === 0 && queue.length > 0) {
      this.notify.success('Offline changes synced.');
      await this.refreshAll();
    }
  }

  private applyLocalUpsert(table: string, payload: Record<string, unknown>) {
    const id = payload['id'] as string;
    if (table === 'menu_items') {
      const mapped = this.mapMenu(payload as unknown as DbMenuItem);
      this.menu.set(
        [mapped, ...this.menu().filter((m) => m.id !== id)].sort(
          (a, b) =>
            a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
        )
      );
    } else if (table === 'orders') {
      const mapped = this.mapOrder(payload as unknown as DbOrder);
      this.orders.set(
        [mapped, ...this.orders().filter((o) => o.id !== id)].sort(
          (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
        )
      );
    } else if (table === 'payments') {
      const mapped = this.mapPayment(payload as unknown as DbPayment);
      this.payments.set(
        [mapped, ...this.payments().filter((p) => p.id !== id)].sort(
          (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
        )
      );
    } else if (table === 'feedback') {
      const mapped = this.mapFeedback(payload as unknown as DbFeedback);
      this.feedback.set(
        [mapped, ...this.feedback().filter((f) => f.id !== id)].sort(
          (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
        )
      );
    }
    this.saveCache();
  }
  private applyLocalDelete(table: string, id: string) {
    if (table === 'menu_items')
      this.menu.set(this.menu().filter((m) => m.id !== id));
    if (table === 'orders')
      this.orders.set(this.orders().filter((o) => o.id !== id));
    if (table === 'payments')
      this.payments.set(this.payments().filter((p) => p.id !== id));
    if (table === 'feedback')
      this.feedback.set(this.feedback().filter((f) => f.id !== id));
    this.saveCache();
  }

  private readQueue(): PendingMutation[] {
    try {
      return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    } catch {
      return [];
    }
  }
  private writeQueue(q: PendingMutation[]) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
    this.pendingCount.set(q.length);
  }
  private enqueue(m: PendingMutation) {
    const q = this.readQueue();
    q.push(m);
    this.writeQueue(q);
  }

  private saveCache() {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        menu: this.menu(),
        orders: this.orders(),
        payments: this.payments(),
        feedback: this.feedback(),
      })
    );
  }
  private loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (v.menu) this.menu.set(v.menu);
      if (v.orders) this.orders.set(v.orders);
      if (v.payments) this.payments.set(v.payments);
      if (v.feedback) this.feedback.set(v.feedback);
    } catch {
      /* ignore */
    }
  }

  // mappers
  private mapMenu = (r: DbMenuItem): MenuItem => ({
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    price: Number(r.price),
    available: r.available,
    chefName: r.chef_name,
    imageUrl: r.image_url || '',
  });
  private mapOrder = (r: DbOrder): Order => ({
    id: r.id,
    tableNumber: r.table_number,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    partySize: r.party_size,
    items: (r.items || []) as OrderItem[],
    status: r.status,
    etaMinutes: r.eta_minutes,
    waiterName: r.waiter_name,
    chefName: r.chef_name,
    notes: r.notes,
    createdAt: +new Date(r.created_at),
    updatedAt: +new Date(r.updated_at),
  });
  private mapPayment = (r: DbPayment): Payment => ({
    id: r.id,
    orderId: r.order_id,
    mode: r.mode,
    total: Number(r.total),
    parts: (r.parts || []) as PaymentPart[],
    createdAt: +new Date(r.created_at),
  });
  private mapFeedback = (r: DbFeedback): Feedback => ({
    id: r.id,
    orderId: r.order_id,
    foodRating: r.food_rating,
    serviceRating: r.service_rating,
    chefName: r.chef_name,
    waiterName: r.waiter_name,
    comment: r.comment,
    createdAt: +new Date(r.created_at),
  });

  private menuToDb(m: MenuItem) {
    return {
      id: m.id,
      name: m.name,
      description: m.description,
      category: m.category,
      price: m.price,
      available: m.available,
      chef_name: m.chefName,
      image_url: m.imageUrl || '',
    };
  }
  private orderToDb(o: Order) {
    return {
      id: o.id,
      table_number: o.tableNumber,
      customer_name: o.customerName,
      customer_phone: o.customerPhone,
      party_size: o.partySize,
      items: o.items,
      status: o.status,
      eta_minutes: o.etaMinutes,
      waiter_name: o.waiterName,
      chef_name: o.chefName,
      notes: o.notes,
      created_at: new Date(o.createdAt).toISOString(),
      updated_at: new Date(o.updatedAt).toISOString(),
    };
  }
  private paymentToDb(p: Payment) {
    return {
      id: p.id,
      order_id: p.orderId,
      mode: p.mode,
      total: p.total,
      parts: p.parts,
      created_at: new Date(p.createdAt).toISOString(),
    };
  }

  private makePart(
    paymentId: string,
    orderId: string,
    payerLabel: string,
    amount: number,
    method: PaymentMethod
  ): PaymentPart {
    return {
      id: uid('part'),
      paymentId,
      orderId,
      payerLabel,
      amount,
      method,
      status: 'pending',
      reference: '',
      createdAt: Date.now(),
    };
  }
}
