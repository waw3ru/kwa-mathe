import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { MenuItem, Order } from '../../../common';
import { AuthService, DataService, NotifyService } from '../../services';
import { OrdersComponent } from './orders.component';

describe('OrdersComponent', () => {
  let orders$: BehaviorSubject<Order[]>;
  let menu$: BehaviorSubject<MenuItem[]>;
  let availableMenu$: BehaviorSubject<MenuItem[]>;
  let isOwner$: BehaviorSubject<boolean>;
  let apiFetchSpy: jasmine.Spy;
  let createOrderSpy: jasmine.Spy;
  let updateOrderStatusSpy: jasmine.Spy;
  let authDestroySpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;
  let router: Router;

  const sampleMenu: MenuItem = {
    id: 'm1',
    name: 'Pilau',
    description: '',
    category: 'Mains',
    price: 300,
    available: true,
    chefName: 'Chef A',
  };

  const sampleOrder: Order = {
    id: 'o1',
    tableNumber: 'T1',
    customerName: 'Jane',
    customerPhone: '',
    partySize: 2,
    items: [
      {
        menuItemId: 'm1',
        name: 'Pilau',
        price: 300,
        quantity: 2,
        chefName: 'Chef A',
      },
    ],
    status: 'ready',
    etaMinutes: 10,
    waiterName: 'Alice',
    chefName: 'Chef A',
    notes: '',
    createdAt: 1,
    updatedAt: 1,
  };

  beforeEach(() => {
    orders$ = new BehaviorSubject<Order[]>([sampleOrder]);
    menu$ = new BehaviorSubject<MenuItem[]>([sampleMenu]);
    availableMenu$ = new BehaviorSubject<MenuItem[]>([sampleMenu]);
    isOwner$ = new BehaviorSubject(true);
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');
    apiFetchSpy = jasmine.createSpy('apiFetch').and.resolveTo({
      users: [
        {
          name: 'Wanjiku',
          email: 'w@example.com',
          role: 'waiter',
          status: 'hired',
          on_leave: false,
        },
        {
          name: 'Leave Waiter',
          email: 'l@example.com',
          role: 'waiter',
          status: 'hired',
          on_leave: true,
        },
        {
          name: 'Chef Bob',
          email: 'c@example.com',
          role: 'chef',
          status: 'hired',
          on_leave: false,
        },
      ],
    });
    createOrderSpy = jasmine.createSpy('createOrder').and.resolveTo();
    updateOrderStatusSpy = jasmine
      .createSpy('updateOrderStatus')
      .and.resolveTo();
    notifySpy = jasmine.createSpyObj('NotifyService', [
      'success',
      'error',
      'info',
    ]);

    TestBed.configureTestingModule({
      imports: [OrdersComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            displayName: 'Alice',
            isOwner$,
            get isOwner() {
              return isOwner$.value;
            },
            apiFetch: apiFetchSpy,
            ngOnDestroy: authDestroySpy,
          },
        },
        {
          provide: DataService,
          useValue: {
            orders$,
            menu$,
            availableMenu$,
            get orders() {
              return orders$.value;
            },
            get menu() {
              return menu$.value;
            },
            get availableMenu() {
              return availableMenu$.value;
            },
            createOrder: createOrderSpy,
            updateOrderStatus: updateOrderStatusSpy,
            orderTotal: (o: Order) =>
              o.items.reduce((s, i) => s + i.price * i.quantity, 0),
            ngOnDestroy: dataDestroySpy,
          },
        },
        { provide: NotifyService, useValue: notifySpy },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('loads only hired, active waiters into waiterOptions', async () => {
    const fixture = TestBed.createComponent(OrdersComponent);
    await new Promise((r) => setTimeout(r, 10));

    expect(
      fixture.componentInstance.waiterOptions().map((o) => o.value)
    ).toEqual(['Alice', 'Wanjiku']);
  });

  it('notifies error when loadWaiters fails', async () => {
    apiFetchSpy.and.rejectWith(new Error('Network fail'));
    TestBed.createComponent(OrdersComponent);
    await new Promise((r) => setTimeout(r, 10));

    expect(notifySpy.error).toHaveBeenCalledWith('Network fail');
  });

  it('adds/merges/removes draft items, validates and submits order', async () => {
    const comp = TestBed.createComponent(OrdersComponent).componentInstance;

    comp.selectedMenuId = 'm1';
    comp.selectedQty = 2;
    comp.addItem();
    comp.selectedMenuId = 'm1';
    comp.selectedQty = 1;
    comp.addItem();

    expect(comp.draftItems().length).toBe(1);
    expect(comp.draftItems()[0].quantity).toBe(3);
    expect(comp.draftTotal()).toBe(900);

    await comp.submit();
    expect(comp.error()).toBe('Table number is required.');

    comp.tableNumber = ' T5 ';
    await comp.submit();
    expect(createOrderSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        tableNumber: 'T5',
        waiterName: 'Alice',
        items: [jasmine.objectContaining({ menuItemId: 'm1', quantity: 3 })],
      })
    );
    expect(notifySpy.success).toHaveBeenCalledWith('Order sent to kitchen.');
    expect(comp.draftItems()).toEqual([]);

    comp.selectedMenuId = 'm1';
    comp.addItem();
    comp.removeItem(0);
    expect(comp.draftItems()).toEqual([]);
  });

  it('does not call apiFetch for waiters and scopes visible orders', async () => {
    isOwner$.next(false);
    orders$.next([
      sampleOrder,
      { ...sampleOrder, id: 'o2', waiterName: 'Other Waiter' },
      { ...sampleOrder, id: 'o3', waiterName: 'Online' },
    ]);

    const fixture = TestBed.createComponent(OrdersComponent);
    await new Promise((r) => setTimeout(r, 10));

    expect(apiFetchSpy).not.toHaveBeenCalled();
    expect(fixture.componentInstance.visibleOrders().map((o) => o.id)).toEqual([
      'o1',
      'o3',
    ]);

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
    expect(dataDestroySpy).toHaveBeenCalled();
  });

  it('marks order served, navigates to payments, filters status, and summarizes items', async () => {
    const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
    const comp = TestBed.createComponent(OrdersComponent).componentInstance;

    await comp.markServed('o1');
    expect(updateOrderStatusSpy).toHaveBeenCalledWith(
      'o1',
      'served',
      null,
      undefined
    );

    comp.goToPay('o1');
    expect(navSpy).toHaveBeenCalledWith(['/payments'], {
      queryParams: { orderId: 'o1' },
    });

    comp.statusFilter.set('pending');
    expect(comp.filteredOrders()).toEqual([]);
    comp.statusFilter.set('ready');
    expect(comp.filteredOrders().length).toBe(1);
    expect(comp.summarize(sampleOrder.items)).toBe('2x Pilau');
  });
});
