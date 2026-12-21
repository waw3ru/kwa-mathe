import { TestBed } from '@angular/core/testing';

import type { MenuItem, Order } from '../../common';
import { AuthService } from './auth.service';
import { DataService } from './data.service';
import { NotifyService } from './notify.service';
import { SupabaseService } from './supabase.service';

interface MockTableResponse {
  data?: unknown;
  error?: unknown;
}

describe('DataService', () => {
  let service: DataService;
  let notifySpy: jasmine.SpyObj<NotifyService>;
  let authStub: { init: jasmine.Spy; isOwner: boolean };
  let tableResponses: Record<string, MockTableResponse>;
  let upsertSpy: jasmine.Spy;
  let deleteSpy: jasmine.Spy;
  let fromSpy: jasmine.Spy;

  const sampleMenuRow = {
    id: 'm1',
    name: 'Nyama Choma',
    description: 'Grilled beef',
    category: 'Mains',
    price: 900,
    available: true,
    chef_name: 'Chef A',
    image_url: '',
    created_at: '2026-01-01T10:00:00.000Z',
  };

  const sampleOrderRow = {
    id: 'o1',
    table_number: 'T1',
    customer_name: 'Jane',
    customer_phone: '0700000000',
    party_size: 2,
    items: [
      {
        menuItemId: 'm1',
        name: 'Nyama Choma',
        price: 900,
        quantity: 2,
        chefName: 'Chef A',
      },
    ],
    status: 'served',
    eta_minutes: 15,
    waiter_name: 'Waiter 1',
    chef_name: 'Chef A',
    notes: '',
    created_at: '2026-01-01T10:00:00.000Z',
    updated_at: '2026-01-01T10:15:00.000Z',
  };

  const samplePaymentRow = {
    id: 'p1',
    order_id: 'o1',
    mode: 'whole',
    total: 1800,
    parts: [
      {
        id: 'part1',
        paymentId: 'p1',
        orderId: 'o1',
        payerLabel: 'Jane',
        amount: 1800,
        method: 'cash',
        status: 'pending',
        reference: '',
        createdAt: 1000,
      },
    ],
    created_at: '2026-01-01T10:20:00.000Z',
  };

  const sampleFeedbackRow = {
    id: 'f1',
    order_id: 'o1',
    food_rating: 5,
    service_rating: 4,
    chef_name: 'Chef A',
    waiter_name: 'Waiter 1',
    comment: 'Great!',
    created_at: '2026-01-01T10:30:00.000Z',
  };

  function createBuilder(table: string) {
    const response = () => tableResponses[table] ?? { data: [], error: null };
    const builder = {
      select: () => builder,
      order: () => builder,
      eq: (col: string, val: unknown) => {
        if (deleteSpy.calls.count() >= 0 && table === '_del') {
          return Promise.resolve({ error: null });
        }
        void col;
        void val;
        return Promise.resolve(response());
      },
      upsert: (payload: Record<string, unknown>) => upsertSpy(table, payload),
      delete: () => ({
        eq: (col: string, id: string) => deleteSpy(table, col, id),
      }),
      then: (
        onFulfilled?: (val: MockTableResponse) => unknown,
        onRejected?: (err: unknown) => unknown
      ) => Promise.resolve(response()).then(onFulfilled, onRejected),
    };
    return builder;
  }

  function setup(online = true) {
    Object.defineProperty(navigator, 'onLine', {
      value: online,
      configurable: true,
    });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        DataService,
        { provide: NotifyService, useValue: notifySpy },
        { provide: AuthService, useValue: authStub },
        { provide: SupabaseService, useValue: { client: { from: fromSpy } } },
      ],
    });
    service = TestBed.inject(DataService);
  }

  beforeEach(() => {
    localStorage.clear();
    tableResponses = {
      menu_items: { data: [sampleMenuRow], error: null },
      orders: { data: [sampleOrderRow], error: null },
      payments: { data: [samplePaymentRow], error: null },
      feedback: { data: [sampleFeedbackRow], error: null },
    };
    notifySpy = jasmine.createSpyObj('NotifyService', [
      'info',
      'success',
      'error',
      'show',
    ]);
    authStub = {
      init: jasmine.createSpy('init').and.resolveTo(),
      isOwner: true,
    };
    upsertSpy = jasmine.createSpy('upsert').and.resolveTo({ error: null });
    deleteSpy = jasmine.createSpy('delete').and.resolveTo({ error: null });
    fromSpy = jasmine
      .createSpy('from')
      .and.callFake((table: string) => createBuilder(table));
    setup(true);
  });

  afterEach(() => {
    service.ngOnDestroy();
    localStorage.clear();
    Object.defineProperty(navigator, 'onLine', {
      value: true,
      configurable: true,
    });
  });

  it('loads cached data from localStorage on creation', () => {
    const cachedMenu: MenuItem[] = [
      {
        id: 'c1',
        name: 'Ugali',
        description: '',
        category: 'Sides',
        price: 100,
        available: true,
        chefName: 'Chef A',
        imageUrl: '',
      },
    ];
    localStorage.setItem('km-cache-v1', JSON.stringify({ menu: cachedMenu }));
    setup(true);

    expect(service.menu).toEqual(cachedMenu);
    expect(service.availableMenu).toEqual(cachedMenu);
  });

  it('awaits auth.init() and queries feedback only for owners', async () => {
    await service.refreshAll();

    expect(authStub.init).toHaveBeenCalled();
    expect(fromSpy).toHaveBeenCalledWith('feedback');
    expect(service.menu.length).toBe(1);
    expect(service.orders.length).toBe(1);
    expect(service.payments.length).toBe(1);
    expect(service.feedback.length).toBe(1);
    expect(service.loading).toBeFalse();

    fromSpy.calls.reset();
    authStub.isOwner = false;
    await service.refreshAll();
    expect(fromSpy).not.toHaveBeenCalledWith('feedback');
    // existing cached feedback is not wiped
    expect(service.feedback.length).toBe(1);
  });

  it('falls back to cache when offline during refreshAll', async () => {
    localStorage.setItem(
      'km-cache-v1',
      JSON.stringify({
        menu: [
          {
            id: 'off1',
            name: 'Chai',
            description: '',
            category: 'Drinks',
            price: 50,
            available: false,
            chefName: 'Chef B',
          },
        ],
      })
    );
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true,
    });

    await service.refreshAll();

    expect(fromSpy).not.toHaveBeenCalled();
    expect(service.menu.length).toBe(1);
    expect(service.availableMenu.length).toBe(0);
    expect(service.loading).toBeFalse();
  });

  it('handles menu CRUD operations', async () => {
    await service.refreshAll();

    await service.addMenuItem({
      name: 'Pilau',
      description: 'Spiced rice',
      category: 'Mains',
      price: 450,
      available: true,
      chefName: 'Chef A',
      imageUrl: '',
    });
    expect(upsertSpy).toHaveBeenCalledWith(
      'menu_items',
      jasmine.objectContaining({ name: 'Pilau', price: 450 })
    );

    await service.updateMenuItem('m1', { price: 950 });
    expect(upsertSpy).toHaveBeenCalledWith(
      'menu_items',
      jasmine.objectContaining({ id: 'm1', price: 950 })
    );

    await service.toggleAvailability('m1');
    expect(upsertSpy).toHaveBeenCalledWith(
      'menu_items',
      jasmine.objectContaining({ id: 'm1', available: false })
    );

    await service.removeMenuItem('m1');
    expect(deleteSpy).toHaveBeenCalledWith('menu_items', 'id', 'm1');
  });

  it('creates orders, updates status, finds orders, and computes orderTotal', async () => {
    await service.refreshAll();

    const order = service.getOrder('o1') as Order;
    expect(order).toBeDefined();
    expect(service.orderTotal(order)).toBe(1800);

    await service.createOrder({
      tableNumber: 'T2',
      customerName: 'Sam',
      customerPhone: '0711111111',
      partySize: 3,
      waiterName: 'W1',
      notes: 'No salt',
      items: [
        {
          menuItemId: 'm1',
          name: 'Nyama Choma',
          price: 900,
          quantity: 1,
          chefName: 'Chef A',
        },
        {
          menuItemId: 'm2',
          name: 'Chai',
          price: 100,
          quantity: 2,
          chefName: 'Chef B',
        },
      ],
    });
    expect(upsertSpy).toHaveBeenCalledWith(
      'orders',
      jasmine.objectContaining({
        table_number: 'T2',
        chef_name: 'Chef A, Chef B',
        status: 'pending',
      })
    );

    await service.updateOrderStatus('o1', 'ready', 10);
    expect(upsertSpy).toHaveBeenCalledWith(
      'orders',
      jasmine.objectContaining({ id: 'o1', status: 'ready', eta_minutes: 10 })
    );
  });

  it('creates whole, equal, and per-contribution payments', async () => {
    await service.refreshAll();
    const order = service.getOrder('o1') as Order;

    // whole mode on served order also transitions order to completed
    await service.createPayment({ order, mode: 'whole', method: 'cash' });
    expect(upsertSpy).toHaveBeenCalledWith(
      'payments',
      jasmine.objectContaining({ mode: 'whole', total: 1800 })
    );
    expect(upsertSpy).toHaveBeenCalledWith(
      'orders',
      jasmine.objectContaining({ id: 'o1', status: 'completed' })
    );

    // equal mode splits with remainder rounded to last person
    const oddOrder: Order = {
      ...order,
      status: 'pending',
      partySize: 3,
      items: [
        {
          menuItemId: 'm1',
          name: 'Item',
          price: 100,
          quantity: 1,
          chefName: 'Chef A',
        },
      ],
    };
    upsertSpy.calls.reset();
    await service.createPayment({
      order: oddOrder,
      mode: 'equal',
      method: 'mpesa',
    });
    const equalPayload = upsertSpy.calls.mostRecent().args[1];
    expect(equalPayload.parts.length).toBe(3);
    expect(equalPayload.parts[0].amount).toBe(33.33);
    expect(equalPayload.parts[1].amount).toBe(33.33);
    expect(equalPayload.parts[2].amount).toBe(33.34);

    // per-contribution mode
    upsertSpy.calls.reset();
    await service.createPayment({
      order: oddOrder,
      mode: 'per-contribution',
      method: 'cash',
      contributions: [
        { payerLabel: 'A', amount: 40, method: 'cash' },
        { payerLabel: '', amount: 60, method: 'card' },
      ],
    });
    const contribPayload = upsertSpy.calls.mostRecent().args[1];
    expect(contribPayload.parts[0].payerLabel).toBe('A');
    expect(contribPayload.parts[1].payerLabel).toBe('Guest');
    expect(service.paymentsForOrder('o1').length).toBe(1);
  });

  it('marks parts paid and reconciles only when all parts are paid', async () => {
    await service.refreshAll();

    // Cannot reconcile pending payment
    await service.reconcilePayment('p1');
    expect(upsertSpy).not.toHaveBeenCalled();

    await service.markPartPaid('p1', 'part1', 'REF-1');
    expect(upsertSpy).toHaveBeenCalledWith(
      'payments',
      jasmine.objectContaining({
        id: 'p1',
        parts: [
          jasmine.objectContaining({ status: 'paid', reference: 'REF-1' }),
        ],
      })
    );

    tableResponses['payments'] = {
      data: [
        {
          ...samplePaymentRow,
          parts: [
            {
              ...samplePaymentRow.parts[0],
              status: 'paid',
              reference: 'REF-1',
            },
          ],
        },
      ],
      error: null,
    };
    await service.refreshAll();
    upsertSpy.calls.reset();

    await service.reconcilePayment('p1');
    expect(upsertSpy).toHaveBeenCalledWith(
      'payments',
      jasmine.objectContaining({
        id: 'p1',
        parts: [jasmine.objectContaining({ status: 'reconciled' })],
      })
    );
  });

  it('adds feedback', async () => {
    await service.addFeedback({
      orderId: 'o1',
      foodRating: 5,
      serviceRating: 4,
      chefName: 'Chef A',
      waiterName: 'W1',
      comment: 'Tasty',
    });

    expect(upsertSpy).toHaveBeenCalledWith(
      'feedback',
      jasmine.objectContaining({
        order_id: 'o1',
        food_rating: 5,
        service_rating: 4,
        comment: 'Tasty',
      })
    );
  });

  it('queues mutations offline and flushes when back online', async () => {
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true,
    });

    await service.addMenuItem({
      name: 'Offline Dish',
      description: '',
      category: 'Mains',
      price: 300,
      available: true,
      chefName: 'Chef A',
      imageUrl: '',
    });

    expect(service.pendingCount).toBe(1);
    expect(service.menu.some((m) => m.name === 'Offline Dish')).toBeTrue();
    expect(notifySpy.info).toHaveBeenCalledWith(
      'Saved offline. Will sync when back online.'
    );

    Object.defineProperty(navigator, 'onLine', {
      value: true,
      configurable: true,
    });
    window.dispatchEvent(new Event('online'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(service.pendingCount).toBe(0);
    expect(upsertSpy).toHaveBeenCalled();
    expect(notifySpy.success).toHaveBeenCalledWith('Offline changes synced.');
  });

  it('updates online$ on offline/online window events and cleans up on destroy', () => {
    const onlineStates: boolean[] = [];
    const sub = service.online$.subscribe((v) => onlineStates.push(v));

    window.dispatchEvent(new Event('offline'));
    expect(service.online).toBeFalse();

    service.ngOnDestroy();
    window.dispatchEvent(new Event('online'));
    // listener removed, so remains false
    expect(service.online).toBeFalse();

    expect(onlineStates).toEqual([true, false]);
    sub.unsubscribe();
  });
});
