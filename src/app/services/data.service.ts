import type { OnDestroy } from '@angular/core';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { BehaviorSubject, map } from 'rxjs';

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
export class DataService implements OnDestroy {
  private readonly menuSubject = new BehaviorSubject<MenuItem[]>([]);
  private readonly ordersSubject = new BehaviorSubject<Order[]>([]);
  private readonly paymentsSubject = new BehaviorSubject<Payment[]>([]);
  private readonly feedbackSubject = new BehaviorSubject<Feedback[]>([]);
  private readonly loadingSubject = new BehaviorSubject<boolean>(false);
  private readonly onlineSubject = new BehaviorSubject<boolean>(isOnline());
  private readonly pendingCountSubject = new BehaviorSubject<number>(0);
  private readonly waitersSubject = new BehaviorSubject<
    { id: string; name: string; role: 'waiter' }[]
  >([]);
  private readonly chefsSubject = new BehaviorSubject<
    { id: string; name: string; role: 'chef' }[]
  >([]);

  readonly menu$: Observable<MenuItem[]> = this.menuSubject.asObservable();
  readonly availableMenu$: Observable<MenuItem[]> = this.menu$.pipe(
    map((items) => items.filter((m) => m.available))
  );
  readonly orders$: Observable<Order[]> = this.ordersSubject.asObservable();
  readonly payments$: Observable<Payment[]> =
    this.paymentsSubject.asObservable();
  readonly feedback$: Observable<Feedback[]> =
    this.feedbackSubject.asObservable();
  readonly loading$: Observable<boolean> = this.loadingSubject.asObservable();
  readonly online$: Observable<boolean> = this.onlineSubject.asObservable();
  readonly pendingCount$: Observable<number> =
    this.pendingCountSubject.asObservable();
  readonly waiters$: Observable<
    { id: string; name: string; role: 'waiter' }[]
  > = this.waitersSubject.asObservable();
  readonly chefs$: Observable<{ id: string; name: string; role: 'chef' }[]> =
    this.chefsSubject.asObservable();

  private readonly supa = inject(SupabaseService);
  private readonly notify = inject(NotifyService);
  private readonly auth = inject(AuthService);

  private readonly onOnline = () => {
    this.onlineSubject.next(true);
    void this.flushQueue();
  };

  private readonly onOffline = () => {
    this.onlineSubject.next(false);
  };

  constructor() {
    this.loadCache();
    this.pendingCountSubject.next(this.readQueue().length);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnline);
      window.addEventListener('offline', this.onOffline);
    }
  }

  ngOnDestroy() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline);
      window.removeEventListener('offline', this.onOffline);
    }
  }

  get menu(): MenuItem[] {
    return this.menuSubject.value;
  }

  get availableMenu(): MenuItem[] {
    return this.menuSubject.value.filter((m) => m.available);
  }

  get orders(): Order[] {
    return this.ordersSubject.value;
  }

  get payments(): Payment[] {
    return this.paymentsSubject.value;
  }

  get feedback(): Feedback[] {
    return this.feedbackSubject.value;
  }

  get loading(): boolean {
    return this.loadingSubject.value;
  }

  get online(): boolean {
    return this.onlineSubject.value;
  }

  get pendingCount(): number {
    return this.pendingCountSubject.value;
  }

  get waiters(): { id: string; name: string; role: 'waiter' }[] {
    return this.waitersSubject.value;
  }

  get chefs(): { id: string; name: string; role: 'chef' }[] {
    return this.chefsSubject.value;
  }

  async refreshAll() {
    this.loadingSubject.next(true);
    try {
      if (!isOnline()) {
        this.loadCache();
        return;
      }
      await this.auth.init();
      const includeFeedback = this.auth.isOwner;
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
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (!menuRes.error && menuRes.data)
        this.menuSubject.next((menuRes.data as DbMenuItem[]).map(this.mapMenu));
      if (!ordersRes.error && ordersRes.data)
        this.ordersSubject.next(
          (ordersRes.data as DbOrder[]).map(this.mapOrder)
        );
      if (!paymentsRes.error && paymentsRes.data)
        this.paymentsSubject.next(
          (paymentsRes.data as DbPayment[]).map(this.mapPayment)
        );
      if (includeFeedback && !feedbackRes.error && feedbackRes.data)
        this.feedbackSubject.next(
          (feedbackRes.data as DbFeedback[]).map(this.mapFeedback)
        );
      this.saveCache();
      await this.flushQueue();
    } catch {
      this.loadCache();
    } finally {
      this.loadingSubject.next(false);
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
    const existing = this.menuSubject.value.find((m) => m.id === itemId);
    if (!existing) return;
    const merged = { ...existing, ...changes, id: itemId };
    await this.upsert('menu_items', this.menuToDb(merged));
    await this.refreshAll();
  }
  async toggleAvailability(itemId: string) {
    const item = this.menuSubject.value.find((m) => m.id === itemId);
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
    const existing = this.ordersSubject.value.find((o) => o.id === orderId);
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
    return this.ordersSubject.value.find((o) => o.id === orderId);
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
    const p = this.paymentsSubject.value.find((x) => x.id === paymentId);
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
    const p = this.paymentsSubject.value.find((x) => x.id === paymentId);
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
    return this.paymentsSubject.value.filter((p) => p.orderId === orderId);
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
    if (remaining.length === 0 && queue.length > 0) {
      this.notify.success('Offline changes synced.');
      await this.refreshAll();
    }
  }

  private applyLocalUpsert(table: string, payload: Record<string, unknown>) {
    const id = payload['id'] as string;
    if (table === 'menu_items') {
      const mapped = this.mapMenu(payload as unknown as DbMenuItem);
      this.menuSubject.next(
        [mapped, ...this.menuSubject.value.filter((m) => m.id !== id)].sort(
          (a, b) =>
            a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
        )
      );
    } else if (table === 'orders') {
      const mapped = this.mapOrder(payload as unknown as DbOrder);
      this.ordersSubject.next(
        [mapped, ...this.ordersSubject.value.filter((o) => o.id !== id)].sort(
          (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
        )
      );
    } else if (table === 'payments') {
      const mapped = this.mapPayment(payload as unknown as DbPayment);
      this.paymentsSubject.next(
        [mapped, ...this.paymentsSubject.value.filter((p) => p.id !== id)].sort(
          (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
        )
      );
    } else if (table === 'feedback') {
      const mapped = this.mapFeedback(payload as unknown as DbFeedback);
      this.feedbackSubject.next(
        [mapped, ...this.feedbackSubject.value.filter((f) => f.id !== id)].sort(
          (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
        )
      );
    }
    this.saveCache();
  }
  private applyLocalDelete(table: string, id: string) {
    if (table === 'menu_items')
      this.menuSubject.next(this.menuSubject.value.filter((m) => m.id !== id));
    if (table === 'orders')
      this.ordersSubject.next(
        this.ordersSubject.value.filter((o) => o.id !== id)
      );
    if (table === 'payments')
      this.paymentsSubject.next(
        this.paymentsSubject.value.filter((p) => p.id !== id)
      );
    if (table === 'feedback')
      this.feedbackSubject.next(
        this.feedbackSubject.value.filter((f) => f.id !== id)
      );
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
    this.pendingCountSubject.next(q.length);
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
        menu: this.menuSubject.value,
        orders: this.ordersSubject.value,
        payments: this.paymentsSubject.value,
        feedback: this.feedbackSubject.value,
      })
    );
  }
  private loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (v.menu) this.menuSubject.next(v.menu);
      if (v.orders) this.ordersSubject.next(v.orders);
      if (v.payments) this.paymentsSubject.next(v.payments);
      if (v.feedback) this.feedbackSubject.next(v.feedback);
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
