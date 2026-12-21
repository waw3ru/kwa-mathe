import type { OnDestroy } from '@angular/core';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { BehaviorSubject, map } from 'rxjs';

import type {
  Delivery,
  DeliveryStatus,
  DeliveryTrackingEvent,
  Feedback,
  MenuItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  Payment,
  PaymentMethod,
  PaymentPart,
  PublicOrderTrace,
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
  order_type?: OrderType;
  tracking_code?: string;
  delivery_address?: string;
  delivery_notes?: string;
  source?: OrderSource;
  created_at: string;
  updated_at: string;
}
interface DbDelivery {
  id: string;
  order_id: string;
  tracking_code: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_notes: string;
  rider_name: string;
  rider_phone: string;
  status: DeliveryStatus;
  eta_minutes: number | null;
  delivery_fee: number;
  current_location: string;
  tracking_history: DeliveryTrackingEvent[];
  dispatched_at: string | null;
  delivered_at: string | null;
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
  delivery_id?: string | null;
  food_rating: number;
  service_rating: number;
  delivery_rating?: number | null;
  chef_name: string;
  waiter_name: string;
  rider_name?: string;
  comment: string;
  source?: 'staff' | 'customer';
  created_at: string;
}

interface PendingMutation {
  id: string;
  table: string;
  op: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  at: number;
}

export interface RecentPublicOrderRef {
  trackingCode: string;
  orderType: OrderType;
  createdAt: number;
  total: number;
}

const CACHE_KEY = 'km-cache-v1';
const QUEUE_KEY = 'km-queue-v1';
const PUBLIC_TRACKING_KEY = 'km-public-tracking-v1';
const TRACKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function uid(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeUuid(prefix: string) {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : uid(prefix);
}

function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

interface SupabaseLikeError {
  code?: string;
  message?: string;
}

function isMissingRpcError(
  error: SupabaseLikeError | null | undefined
): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST202' ||
    /could not find the function|schema cache/i.test(error.message ?? '')
  );
}

function isMissingColumnError(
  error: SupabaseLikeError | null | undefined
): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST204' ||
    /could not find the .* column|column .* does not exist/i.test(
      error.message ?? ''
    )
  );
}

function isMissingTableError(
  error: SupabaseLikeError | null | undefined
): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /could not find the table|relation .* does not exist/i.test(
      error.message ?? ''
    )
  );
}

function isPermissionError(
  error: SupabaseLikeError | null | undefined
): boolean {
  if (!error) return false;
  return (
    error.code === '42501' ||
    /row-level security|permission denied/i.test(error.message ?? '')
  );
}

function extractTrackingCodeFromNotes(notes: string): string | null {
  const match = (notes || '').match(/\[(KM-[A-Z0-9]{4,12})\]/i);
  return match ? match[1].toUpperCase() : null;
}

const PUBLIC_ORDER_SCHEMA_ERROR =
  'Public ordering requires running the latest supabase/schema.sql in your Supabase SQL Editor to enable place_public_order.';

export function generateTrackingCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.random() * TRACKING_ALPHABET.length);
    code += TRACKING_ALPHABET[idx];
  }
  return `KM-${code}`;
}

@Injectable({ providedIn: 'root' })
export class DataService implements OnDestroy {
  private readonly menuSubject = new BehaviorSubject<MenuItem[]>([]);
  private readonly ordersSubject = new BehaviorSubject<Order[]>([]);
  private readonly deliveriesSubject = new BehaviorSubject<Delivery[]>([]);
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
  readonly deliveries$: Observable<Delivery[]> =
    this.deliveriesSubject.asObservable();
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

  private listenersAttached = false;

  private readonly onOnline = () => {
    this.onlineSubject.next(true);
    if (this.auth.user) {
      void this.flushQueue();
    }
  };

  private readonly onOffline = () => {
    this.onlineSubject.next(false);
  };

  constructor() {
    this.loadCache();
    this.pendingCountSubject.next(this.readQueue().length);
    this.attachListeners();
  }

  private attachListeners() {
    if (this.listenersAttached || typeof window === 'undefined') return;
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    this.listenersAttached = true;
  }

  ngOnDestroy() {
    if (this.listenersAttached && typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline);
      window.removeEventListener('offline', this.onOffline);
      this.listenersAttached = false;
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

  get deliveries(): Delivery[] {
    return this.deliveriesSubject.value;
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

  clearPrivateData() {
    this.ordersSubject.next([]);
    this.deliveriesSubject.next([]);
    this.paymentsSubject.next([]);
    this.feedbackSubject.next([]);
    this.saveCache();
  }

  async refreshAll() {
    this.attachListeners();
    this.loadingSubject.next(true);
    try {
      if (!isOnline()) {
        this.loadCache();
        return;
      }
      await this.auth.init();
      const isAuthenticated = Boolean(this.auth.user);
      const isOwner = this.auth.isOwner;
      const isWaiter = this.auth.isWaiter;
      const includeOrders =
        isAuthenticated && (isOwner || isWaiter || this.auth.isChef);
      const includePayments = isAuthenticated && (isOwner || isWaiter);
      const includeDeliveries = isAuthenticated && (isOwner || isWaiter);
      const includeFeedback = isAuthenticated && isOwner;

      const menuQuery = this.supa.client.from('menu_items').select('*');
      const filteredMenuQuery = isAuthenticated
        ? menuQuery
        : menuQuery.eq('available', true);

      const [menuRes, ordersRes, deliveriesRes, paymentsRes, feedbackRes] =
        await Promise.all([
          filteredMenuQuery.order('category').order('name'),
          includeOrders
            ? this.supa.client
                .from('orders')
                .select('*')
                .order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          includeDeliveries
            ? this.supa.client
                .from('deliveries')
                .select('*')
                .order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          includePayments
            ? this.supa.client
                .from('payments')
                .select('*')
                .order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          includeFeedback
            ? this.supa.client
                .from('feedback')
                .select('*')
                .order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
        ]);

      if (!menuRes.error && menuRes.data)
        this.menuSubject.next((menuRes.data as DbMenuItem[]).map(this.mapMenu));

      if (!includeOrders) {
        this.ordersSubject.next([]);
      } else if (!ordersRes.error && ordersRes.data) {
        this.ordersSubject.next(
          (ordersRes.data as DbOrder[]).map(this.mapOrder)
        );
      }

      if (!includeDeliveries) {
        this.deliveriesSubject.next([]);
      } else if (!deliveriesRes.error && deliveriesRes.data) {
        this.deliveriesSubject.next(
          (deliveriesRes.data as DbDelivery[]).map(this.mapDelivery)
        );
      }

      if (!includePayments) {
        this.paymentsSubject.next([]);
      } else if (!paymentsRes.error && paymentsRes.data) {
        this.paymentsSubject.next(
          (paymentsRes.data as DbPayment[]).map(this.mapPayment)
        );
      }

      if (!includeFeedback) {
        this.feedbackSubject.next([]);
      } else if (!feedbackRes.error && feedbackRes.data) {
        this.feedbackSubject.next(
          (feedbackRes.data as DbFeedback[]).map(this.mapFeedback)
        );
      }

      this.saveCache();
      if (isAuthenticated) {
        await this.flushQueue();
      }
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
        id: makeUuid('menu'),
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
    orderType?: OrderType;
    deliveryAddress?: string;
    deliveryNotes?: string;
    source?: OrderSource;
  }): Promise<Order> {
    const nowIso = new Date().toISOString();
    const orderType: OrderType = input.orderType ?? 'dine-in';
    const trackingCode = generateTrackingCode();
    const chefs = Array.from(new Set(input.items.map((i) => i.chefName)))
      .filter(Boolean)
      .join(', ');
    const orderId = makeUuid('ord');
    const row: DbOrder = {
      id: orderId,
      table_number: input.tableNumber,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      party_size: input.partySize,
      items: input.items,
      status: 'pending',
      eta_minutes: null,
      waiter_name: input.waiterName,
      chef_name: chefs,
      notes: input.notes,
      order_type: orderType,
      tracking_code: trackingCode,
      delivery_address: (input.deliveryAddress ?? '').trim(),
      delivery_notes: (input.deliveryNotes ?? '').trim(),
      source: input.source ?? 'staff',
      created_at: nowIso,
      updated_at: nowIso,
    };
    await this.upsert('orders', row as unknown as Record<string, unknown>);

    const createdOrder = this.mapOrder(row);
    if (orderType === 'delivery') {
      const deliveryRow = this.buildDeliveryDbRow({
        order: createdOrder,
        deliveryAddress: createdOrder.deliveryAddress ?? '',
        deliveryNotes: createdOrder.deliveryNotes ?? '',
        customerName: createdOrder.customerName,
        customerPhone: createdOrder.customerPhone,
        updatedBy: input.waiterName || 'Staff',
      });
      await this.upsert(
        'deliveries',
        deliveryRow as unknown as Record<string, unknown>
      );
    }

    await this.refreshAll();
    return createdOrder;
  }

  async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    etaMinutes: number | null,
    waiterName?: string
  ) {
    const existing = this.ordersSubject.value.find((o) => o.id === orderId);
    if (!existing) return;
    const row = {
      ...this.orderToDb(existing),
      status,
      eta_minutes: etaMinutes,
      ...(waiterName !== undefined ? { waiter_name: waiterName } : {}),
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

  // Deliveries
  async createDelivery(input: {
    order: Order;
    deliveryAddress: string;
    deliveryNotes?: string;
    customerName?: string;
    customerPhone?: string;
    riderName?: string;
    riderPhone?: string;
    deliveryFee?: number;
    etaMinutes?: number | null;
  }): Promise<Delivery> {
    const row = this.buildDeliveryDbRow({
      ...input,
      updatedBy: this.auth.displayName || 'Staff',
    });
    await this.upsert('deliveries', row as unknown as Record<string, unknown>);
    await this.refreshAll();
    return this.mapDelivery(row);
  }

  async updateDelivery(
    deliveryId: string,
    patch: {
      status?: DeliveryStatus;
      riderName?: string;
      riderPhone?: string;
      etaMinutes?: number | null;
      deliveryFee?: number;
      currentLocation?: string;
      note?: string;
    }
  ) {
    const existing = this.deliveriesSubject.value.find(
      (d) => d.id === deliveryId
    );
    if (!existing) return;

    const now = Date.now();
    const nextStatus: DeliveryStatus = patch.status ?? existing.status;
    const nextLocation =
      patch.currentLocation !== undefined
        ? patch.currentLocation.trim()
        : existing.currentLocation;
    const historyNote = (patch.note ?? '').trim();

    const shouldAppendEvent =
      nextStatus !== existing.status ||
      historyNote.length > 0 ||
      (patch.currentLocation !== undefined &&
        nextLocation !== existing.currentLocation);

    const trackingHistory: DeliveryTrackingEvent[] = shouldAppendEvent
      ? [
          ...existing.trackingHistory,
          {
            status: nextStatus,
            note: historyNote || this.defaultDeliveryNote(nextStatus),
            location: nextLocation,
            timestamp: now,
            updatedBy: this.auth.displayName || 'Staff',
          },
        ]
      : existing.trackingHistory;

    const isDispatched = ['assigned', 'picked_up', 'in_transit'].includes(
      nextStatus
    );
    const updated: Delivery = {
      ...existing,
      status: nextStatus,
      riderName:
        patch.riderName !== undefined
          ? patch.riderName.trim()
          : existing.riderName,
      riderPhone:
        patch.riderPhone !== undefined
          ? patch.riderPhone.trim()
          : existing.riderPhone,
      etaMinutes:
        patch.etaMinutes !== undefined ? patch.etaMinutes : existing.etaMinutes,
      deliveryFee:
        patch.deliveryFee !== undefined
          ? Math.max(0, Number(patch.deliveryFee) || 0)
          : existing.deliveryFee,
      currentLocation: nextLocation,
      trackingHistory,
      dispatchedAt:
        existing.dispatchedAt ?? (isDispatched ? now : existing.dispatchedAt),
      deliveredAt:
        nextStatus === 'delivered'
          ? (existing.deliveredAt ?? now)
          : existing.deliveredAt,
      updatedAt: now,
    };

    await this.upsert(
      'deliveries',
      this.deliveryToDb(updated) as unknown as Record<string, unknown>
    );

    if (nextStatus === 'delivered') {
      const order = this.getOrder(existing.orderId);
      if (order && !['completed', 'cancelled'].includes(order.status)) {
        const orderPayments = this.paymentsForOrder(order.id);
        const allPaid =
          orderPayments.length > 0 &&
          orderPayments.every(
            (p) =>
              p.parts.length > 0 &&
              p.parts.every(
                (pt) => pt.status === 'paid' || pt.status === 'reconciled'
              )
          );
        await this.updateOrderStatus(
          order.id,
          allPaid ? 'completed' : 'served',
          order.etaMinutes
        );
        return;
      }
    }

    await this.refreshAll();
  }

  getDelivery(deliveryId: string): Delivery | undefined {
    return this.deliveriesSubject.value.find((d) => d.id === deliveryId);
  }

  getDeliveryForOrder(orderId: string): Delivery | undefined {
    return this.deliveriesSubject.value.find((d) => d.orderId === orderId);
  }

  feedbackForDelivery(deliveryId: string): Feedback | undefined {
    return this.feedbackSubject.value.find((f) => f.deliveryId === deliveryId);
  }

  feedbackForOrder(orderId: string): Feedback | undefined {
    return this.feedbackSubject.value.find((f) => f.orderId === orderId);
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
    const paymentId = makeUuid('pay');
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
    const row: Record<string, unknown> = {
      id: makeUuid('fb'),
      order_id: input.orderId,
      delivery_id: input.deliveryId ?? null,
      food_rating: input.foodRating,
      service_rating: input.serviceRating,
      delivery_rating:
        input.deliveryId && input.deliveryRating != null
          ? Number(input.deliveryRating)
          : null,
      chef_name: input.chefName,
      waiter_name: input.waiterName,
      rider_name: input.riderName ?? '',
      comment: input.comment,
      source: input.source ?? 'staff',
      created_at: new Date().toISOString(),
    };
    await this.upsert('feedback', row);
    await this.refreshAll();
  }

  // Public customer operations
  async placePublicOrder(input: {
    orderType: OrderType;
    tableNumber?: string;
    customerName: string;
    customerPhone: string;
    partySize?: number;
    deliveryAddress?: string;
    deliveryNotes?: string;
    notes?: string;
    items: OrderItem[];
  }): Promise<{
    trackingCode: string;
    order: Order;
    delivery: Delivery | null;
  }> {
    const total = input.items.reduce((s, i) => s + i.price * i.quantity, 0);

    if (!isOnline()) {
      const created = await this.createOrder({
        tableNumber:
          input.tableNumber?.trim() ||
          (input.orderType === 'delivery'
            ? 'DELIVERY'
            : input.orderType === 'pickup'
              ? 'PICKUP'
              : 'ONLINE'),
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        partySize: Math.max(1, Number(input.partySize) || 1),
        waiterName: 'Online',
        notes: (input.notes ?? '').trim(),
        items: input.items,
        orderType: input.orderType,
        deliveryAddress: input.deliveryAddress,
        deliveryNotes: input.deliveryNotes,
        source: 'public',
      });
      const delivery = this.getDeliveryForOrder(created.id) ?? null;
      const trackingCode = created.trackingCode ?? created.id.slice(-6);
      this.rememberPublicTrackingCode({
        trackingCode,
        orderType: input.orderType,
        createdAt: created.createdAt,
        total,
      });
      return { trackingCode, order: created, delivery };
    }

    const { data, error } = await this.supa.client.rpc('place_public_order', {
      p_order_type: input.orderType,
      p_table_number: (input.tableNumber ?? '').trim(),
      p_customer_name: input.customerName.trim(),
      p_customer_phone: input.customerPhone.trim(),
      p_party_size: Math.max(1, Number(input.partySize) || 1),
      p_delivery_address: (input.deliveryAddress ?? '').trim(),
      p_delivery_notes: (input.deliveryNotes ?? '').trim(),
      p_notes: (input.notes ?? '').trim(),
      p_items: input.items.map((item) => ({
        menuItemId: item.menuItemId,
        quantity: item.quantity,
      })),
    });

    if (error || !data) {
      if (isMissingRpcError(error)) {
        return this.placePublicOrderFallback(input, total);
      }
      throw new Error(error?.message || 'Could not place your order.');
    }

    const payload = data as {
      tracking_code: string;
      order: DbOrder;
      delivery: DbDelivery | null;
    };
    const order = this.mapOrder(payload.order);
    const delivery = payload.delivery
      ? this.mapDelivery(payload.delivery)
      : null;
    const trackingCode = payload.tracking_code || order.trackingCode || '';
    this.rememberPublicTrackingCode({
      trackingCode,
      orderType: input.orderType,
      createdAt: order.createdAt,
      total: this.orderTotal(order),
    });
    return { trackingCode, order, delivery };
  }

  private async placePublicOrderFallback(
    input: {
      orderType: OrderType;
      tableNumber?: string;
      customerName: string;
      customerPhone: string;
      partySize?: number;
      deliveryAddress?: string;
      deliveryNotes?: string;
      notes?: string;
      items: OrderItem[];
    },
    total: number
  ): Promise<{
    trackingCode: string;
    order: Order;
    delivery: Delivery | null;
  }> {
    const nowIso = new Date().toISOString();
    const orderId = makeUuid('ord');
    const trackingCode = generateTrackingCode();
    const tableNumber =
      input.tableNumber?.trim() ||
      (input.orderType === 'delivery'
        ? 'DELIVERY'
        : input.orderType === 'pickup'
          ? 'PICKUP'
          : 'ONLINE');
    const chefs = Array.from(new Set(input.items.map((i) => i.chefName)))
      .filter(Boolean)
      .join(', ');
    const baseNotes = (input.notes ?? '').trim();
    const deliveryAddress = (input.deliveryAddress ?? '').trim();
    const deliveryNotes = (input.deliveryNotes ?? '').trim();

    const fullRow: DbOrder = {
      id: orderId,
      table_number: tableNumber,
      customer_name: input.customerName.trim(),
      customer_phone: input.customerPhone.trim(),
      party_size: Math.max(1, Number(input.partySize) || 1),
      items: input.items,
      status: 'pending',
      eta_minutes: null,
      waiter_name: 'Online',
      chef_name: chefs,
      notes: baseNotes,
      order_type: input.orderType,
      tracking_code: trackingCode,
      delivery_address: deliveryAddress,
      delivery_notes: deliveryNotes,
      source: 'public',
      created_at: nowIso,
      updated_at: nowIso,
    };

    let insertRes = await this.supa.client.from('orders').insert(fullRow);

    if (insertRes.error && isMissingColumnError(insertRes.error)) {
      const annotatedNotes = [
        `[${trackingCode}]`,
        input.orderType !== 'dine-in' ? `Type: ${input.orderType}` : '',
        deliveryAddress ? `Address: ${deliveryAddress}` : '',
        deliveryNotes ? `Delivery note: ${deliveryNotes}` : '',
        baseNotes,
      ]
        .filter(Boolean)
        .join(' | ');
      insertRes = await this.supa.client.from('orders').insert({
        id: orderId,
        table_number: tableNumber,
        customer_name: input.customerName.trim(),
        customer_phone: input.customerPhone.trim(),
        party_size: Math.max(1, Number(input.partySize) || 1),
        items: input.items,
        status: 'pending',
        eta_minutes: null,
        waiter_name: 'Online',
        chef_name: chefs,
        notes: annotatedNotes,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }

    if (insertRes.error) {
      if (isPermissionError(insertRes.error)) {
        throw new Error(PUBLIC_ORDER_SCHEMA_ERROR);
      }
      throw new Error(insertRes.error.message || 'Could not place your order.');
    }

    const order = this.mapOrder(fullRow);
    let delivery: Delivery | null = null;
    if (input.orderType === 'delivery') {
      const deliveryRow = this.buildDeliveryDbRow({
        order,
        deliveryAddress,
        deliveryNotes,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        updatedBy: 'Customer',
      });
      const delRes = await this.supa.client
        .from('deliveries')
        .insert(deliveryRow);
      if (!delRes.error) {
        delivery = this.mapDelivery(deliveryRow);
      } else if (
        !isMissingTableError(delRes.error) &&
        !isMissingColumnError(delRes.error) &&
        !isPermissionError(delRes.error)
      ) {
        delivery = null;
      }
    }

    this.rememberPublicTrackingCode({
      trackingCode,
      orderType: input.orderType,
      createdAt: order.createdAt,
      total,
    });
    return { trackingCode, order, delivery };
  }

  async tracePublicOrder(
    trackingCode: string
  ): Promise<PublicOrderTrace | null> {
    const code = trackingCode.trim();
    if (!code) return null;

    if (isOnline()) {
      try {
        const { data, error } = await this.supa.client.rpc(
          'trace_public_order',
          {
            p_tracking_code: code,
          }
        );
        if (!error && data) {
          const payload = data as {
            order: DbOrder;
            delivery: DbDelivery | null;
            has_feedback?: boolean;
          };
          const order = this.mapOrder(payload.order);
          const delivery = payload.delivery
            ? this.mapDelivery(payload.delivery)
            : null;
          return {
            order,
            delivery,
            hasFeedback: Boolean(payload.has_feedback),
            total: this.orderTotal(order),
          };
        }
        if (error && isMissingRpcError(error)) {
          const fallbackTrace = await this.tracePublicOrderFallback(code);
          if (fallbackTrace) return fallbackTrace;
        }
      } catch {
        // fall through to local lookup
      }
    }

    const upper = code.toUpperCase();
    const order = this.ordersSubject.value.find(
      (o) =>
        (o.trackingCode ?? '').toUpperCase() === upper ||
        extractTrackingCodeFromNotes(o.notes) === upper ||
        o.id === code
    );
    if (!order) return null;
    const delivery = this.getDeliveryForOrder(order.id) ?? null;
    const hasFeedback =
      Boolean(this.feedbackForOrder(order.id)) ||
      (delivery ? Boolean(this.feedbackForDelivery(delivery.id)) : false);
    return {
      order,
      delivery,
      hasFeedback,
      total: this.orderTotal(order),
    };
  }

  private async tracePublicOrderFallback(
    code: string
  ): Promise<PublicOrderTrace | null> {
    const upper = code.toUpperCase();
    let orderRow: DbOrder | null = null;

    const byCode = await this.supa.client
      .from('orders')
      .select('*')
      .eq('tracking_code', upper)
      .limit(1);

    if (!byCode.error && byCode.data && byCode.data.length > 0) {
      orderRow = byCode.data[0] as DbOrder;
    } else if (byCode.error && isMissingColumnError(byCode.error)) {
      const allRes = await this.supa.client
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (!allRes.error && Array.isArray(allRes.data)) {
        const found = (allRes.data as DbOrder[]).find(
          (o) =>
            extractTrackingCodeFromNotes(o.notes) === upper || o.id === code
        );
        orderRow = found ?? null;
      }
    } else {
      const byId = await this.supa.client
        .from('orders')
        .select('*')
        .eq('id', code)
        .limit(1);
      if (!byId.error && byId.data && byId.data.length > 0) {
        orderRow = byId.data[0] as DbOrder;
      }
    }

    if (!orderRow) return null;
    const order = this.mapOrder({
      ...orderRow,
      tracking_code:
        orderRow.tracking_code ||
        extractTrackingCodeFromNotes(orderRow.notes) ||
        undefined,
    });

    let delivery: Delivery | null = null;
    const delRes = await this.supa.client
      .from('deliveries')
      .select('*')
      .eq('order_id', order.id)
      .order('created_at', { ascending: false })
      .limit(1);
    if (!delRes.error && delRes.data && delRes.data.length > 0) {
      delivery = this.mapDelivery(delRes.data[0] as DbDelivery);
    }

    return {
      order,
      delivery,
      hasFeedback: false,
      total: this.orderTotal(order),
    };
  }

  async submitPublicFeedback(input: {
    trackingCode: string;
    foodRating: number;
    serviceRating: number;
    deliveryRating?: number | null;
    comment?: string;
  }): Promise<void> {
    const { error } = await this.supa.client.rpc('submit_public_feedback', {
      p_tracking_code: input.trackingCode.trim(),
      p_food_rating: Number(input.foodRating),
      p_service_rating: Number(input.serviceRating),
      p_delivery_rating:
        input.deliveryRating != null ? Number(input.deliveryRating) : null,
      p_comment: (input.comment ?? '').trim(),
    });
    if (error) {
      if (isMissingRpcError(error)) {
        await this.submitPublicFeedbackFallback(input);
        return;
      }
      throw new Error(error.message || 'Could not submit feedback.');
    }
  }

  private async submitPublicFeedbackFallback(input: {
    trackingCode: string;
    foodRating: number;
    serviceRating: number;
    deliveryRating?: number | null;
    comment?: string;
  }): Promise<void> {
    const trace = await this.tracePublicOrderFallback(
      input.trackingCode.trim()
    );
    if (!trace) {
      throw new Error(PUBLIC_ORDER_SCHEMA_ERROR);
    }

    const fbId = makeUuid('fb');
    const nowIso = new Date().toISOString();
    const fullRow: Record<string, unknown> = {
      id: fbId,
      order_id: trace.order.id,
      delivery_id: trace.delivery?.id ?? null,
      food_rating: Number(input.foodRating),
      service_rating: Number(input.serviceRating),
      delivery_rating:
        trace.delivery && input.deliveryRating != null
          ? Number(input.deliveryRating)
          : null,
      chef_name: trace.order.chefName,
      waiter_name: trace.order.waiterName,
      rider_name: trace.delivery?.riderName ?? '',
      comment: (input.comment ?? '').trim(),
      source: 'customer',
      created_at: nowIso,
    };

    let insertRes = await this.supa.client.from('feedback').insert(fullRow);
    if (insertRes.error && isMissingColumnError(insertRes.error)) {
      insertRes = await this.supa.client.from('feedback').insert({
        id: fbId,
        order_id: trace.order.id,
        food_rating: Number(input.foodRating),
        service_rating: Number(input.serviceRating),
        chef_name: trace.order.chefName,
        waiter_name: trace.order.waiterName,
        comment: (input.comment ?? '').trim(),
        created_at: nowIso,
      });
    }

    if (insertRes.error) {
      if (isPermissionError(insertRes.error)) {
        throw new Error(PUBLIC_ORDER_SCHEMA_ERROR);
      }
      throw new Error(insertRes.error.message || 'Could not submit feedback.');
    }
  }

  getRecentPublicTrackingCodes(): RecentPublicOrderRef[] {
    try {
      const raw = localStorage.getItem(PUBLIC_TRACKING_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  rememberPublicTrackingCode(ref: RecentPublicOrderRef) {
    if (!ref.trackingCode) return;
    const existing = this.getRecentPublicTrackingCodes().filter(
      (entry) =>
        entry.trackingCode.toUpperCase() !== ref.trackingCode.toUpperCase()
    );
    const updated = [ref, ...existing].slice(0, 8);
    try {
      localStorage.setItem(PUBLIC_TRACKING_KEY, JSON.stringify(updated));
    } catch {
      /* ignore */
    }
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
    } else if (table === 'deliveries') {
      const mapped = this.mapDelivery(payload as unknown as DbDelivery);
      this.deliveriesSubject.next(
        [
          mapped,
          ...this.deliveriesSubject.value.filter((d) => d.id !== id),
        ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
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
    if (table === 'deliveries')
      this.deliveriesSubject.next(
        this.deliveriesSubject.value.filter((d) => d.id !== id)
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
        deliveries: this.deliveriesSubject.value,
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
      if (v.deliveries) this.deliveriesSubject.next(v.deliveries);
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
    orderType: r.order_type ?? 'dine-in',
    trackingCode: r.tracking_code || `KM-${r.id.slice(-6).toUpperCase()}`,
    deliveryAddress: r.delivery_address ?? '',
    deliveryNotes: r.delivery_notes ?? '',
    source: r.source ?? 'staff',
    createdAt: +new Date(r.created_at),
    updatedAt: +new Date(r.updated_at),
  });
  private mapDelivery = (r: DbDelivery): Delivery => ({
    id: r.id,
    orderId: r.order_id,
    trackingCode: r.tracking_code || '',
    customerName: r.customer_name || '',
    customerPhone: r.customer_phone || '',
    deliveryAddress: r.delivery_address || '',
    deliveryNotes: r.delivery_notes || '',
    riderName: r.rider_name || '',
    riderPhone: r.rider_phone || '',
    status: r.status,
    etaMinutes: r.eta_minutes,
    deliveryFee: Number(r.delivery_fee || 0),
    currentLocation: r.current_location || '',
    trackingHistory: (r.tracking_history || []) as DeliveryTrackingEvent[],
    dispatchedAt: r.dispatched_at ? +new Date(r.dispatched_at) : null,
    deliveredAt: r.delivered_at ? +new Date(r.delivered_at) : null,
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
    deliveryId: r.delivery_id ?? null,
    foodRating: r.food_rating,
    serviceRating: r.service_rating,
    deliveryRating: r.delivery_rating ?? null,
    chefName: r.chef_name,
    waiterName: r.waiter_name,
    riderName: r.rider_name ?? '',
    comment: r.comment,
    source: r.source ?? 'staff',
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
      order_type: o.orderType ?? 'dine-in',
      tracking_code: o.trackingCode ?? null,
      delivery_address: o.deliveryAddress ?? '',
      delivery_notes: o.deliveryNotes ?? '',
      source: o.source ?? 'staff',
      created_at: new Date(o.createdAt).toISOString(),
      updated_at: new Date(o.updatedAt).toISOString(),
    };
  }
  private deliveryToDb(d: Delivery): DbDelivery {
    return {
      id: d.id,
      order_id: d.orderId,
      tracking_code: d.trackingCode,
      customer_name: d.customerName,
      customer_phone: d.customerPhone,
      delivery_address: d.deliveryAddress,
      delivery_notes: d.deliveryNotes,
      rider_name: d.riderName,
      rider_phone: d.riderPhone,
      status: d.status,
      eta_minutes: d.etaMinutes,
      delivery_fee: d.deliveryFee,
      current_location: d.currentLocation,
      tracking_history: d.trackingHistory,
      dispatched_at: d.dispatchedAt
        ? new Date(d.dispatchedAt).toISOString()
        : null,
      delivered_at: d.deliveredAt
        ? new Date(d.deliveredAt).toISOString()
        : null,
      created_at: new Date(d.createdAt).toISOString(),
      updated_at: new Date(d.updatedAt).toISOString(),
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

  private buildDeliveryDbRow(input: {
    order: Order;
    deliveryAddress: string;
    deliveryNotes?: string;
    customerName?: string;
    customerPhone?: string;
    riderName?: string;
    riderPhone?: string;
    deliveryFee?: number;
    etaMinutes?: number | null;
    updatedBy?: string;
  }): DbDelivery {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const riderName = (input.riderName ?? '').trim();
    const status: DeliveryStatus = riderName ? 'assigned' : 'pending';
    return {
      id: makeUuid('del'),
      order_id: input.order.id,
      tracking_code:
        input.order.trackingCode ||
        `KM-${input.order.id.slice(-6).toUpperCase()}`,
      customer_name: (input.customerName ?? input.order.customerName).trim(),
      customer_phone: (input.customerPhone ?? input.order.customerPhone).trim(),
      delivery_address: input.deliveryAddress.trim(),
      delivery_notes: (
        input.deliveryNotes ??
        input.order.deliveryNotes ??
        ''
      ).trim(),
      rider_name: riderName,
      rider_phone: (input.riderPhone ?? '').trim(),
      status,
      eta_minutes: input.etaMinutes ?? input.order.etaMinutes ?? null,
      delivery_fee: Math.max(0, Number(input.deliveryFee) || 0),
      current_location: '',
      tracking_history: [
        {
          status,
          note: riderName
            ? `Assigned to ${riderName}.`
            : 'Delivery created and awaiting rider assignment.',
          location: '',
          timestamp: now,
          updatedBy: input.updatedBy || 'Staff',
        },
      ],
      dispatched_at: riderName ? nowIso : null,
      delivered_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
  }

  private defaultDeliveryNote(status: DeliveryStatus): string {
    switch (status) {
      case 'pending':
        return 'Awaiting rider assignment.';
      case 'assigned':
        return 'Rider assigned.';
      case 'picked_up':
        return 'Order picked up from kitchen.';
      case 'in_transit':
        return 'Rider is on the way.';
      case 'delivered':
        return 'Order delivered to customer.';
      case 'failed':
        return 'Delivery attempt failed.';
      case 'cancelled':
        return 'Delivery cancelled.';
    }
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
