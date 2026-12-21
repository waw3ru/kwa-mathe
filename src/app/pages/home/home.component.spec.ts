import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { Delivery, MenuItem, Order, Payment } from '../../../common';
import { AuthService, DataService, ThemeService } from '../../services';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let displayName$: BehaviorSubject<string>;
  let isOwner$: BehaviorSubject<boolean>;
  let isChef$: BehaviorSubject<boolean>;
  let isWaiter$: BehaviorSubject<boolean>;
  let orders$: BehaviorSubject<Order[]>;
  let deliveries$: BehaviorSubject<Delivery[]>;
  let availableMenu$: BehaviorSubject<MenuItem[]>;
  let payments$: BehaviorSubject<Payment[]>;
  let pendingCount$: BehaviorSubject<number>;
  let authDestroySpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;

  beforeEach(() => {
    displayName$ = new BehaviorSubject('Alice');
    isOwner$ = new BehaviorSubject(true);
    isChef$ = new BehaviorSubject(false);
    isWaiter$ = new BehaviorSubject(false);
    orders$ = new BehaviorSubject<Order[]>([
      {
        id: 'o1',
        tableNumber: 'T1',
        customerName: 'Jane',
        customerPhone: '',
        partySize: 2,
        items: [],
        status: 'pending',
        etaMinutes: null,
        waiterName: 'W1',
        chefName: 'C1',
        notes: '',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'o2',
        tableNumber: 'T2',
        customerName: 'Bob',
        customerPhone: '',
        partySize: 1,
        items: [],
        status: 'served',
        etaMinutes: 10,
        waiterName: 'W1',
        chefName: 'C1',
        notes: '',
        createdAt: 2,
        updatedAt: 2,
      },
      {
        id: 'o3',
        tableNumber: 'T3',
        customerName: 'C',
        customerPhone: '',
        partySize: 1,
        items: [],
        status: 'completed',
        etaMinutes: null,
        waiterName: 'W1',
        chefName: 'C1',
        notes: '',
        createdAt: 3,
        updatedAt: 3,
      },
    ]);
    availableMenu$ = new BehaviorSubject<MenuItem[]>([
      {
        id: 'm1',
        name: 'Ugali',
        description: '',
        category: 'Sides',
        price: 100,
        available: true,
        chefName: 'C1',
      },
    ]);
    payments$ = new BehaviorSubject<Payment[]>([
      {
        id: 'p1',
        orderId: 'o3',
        mode: 'whole',
        total: 1000,
        createdAt: 1,
        parts: [
          {
            id: 'pt1',
            paymentId: 'p1',
            orderId: 'o3',
            payerLabel: 'C',
            amount: 600,
            method: 'cash',
            status: 'paid',
            reference: '',
            createdAt: 1,
          },
          {
            id: 'pt2',
            paymentId: 'p1',
            orderId: 'o3',
            payerLabel: 'D',
            amount: 400,
            method: 'cash',
            status: 'pending',
            reference: '',
            createdAt: 1,
          },
        ],
      },
    ]);
    pendingCount$ = new BehaviorSubject(2);
    deliveries$ = new BehaviorSubject<Delivery[]>([]);
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');

    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            displayName$,
            isOwner$,
            isChef$,
            isWaiter$,
            get displayName() {
              return displayName$.value;
            },
            get isOwner() {
              return isOwner$.value;
            },
            get isChef() {
              return isChef$.value;
            },
            get isWaiter() {
              return isWaiter$.value;
            },
            ngOnDestroy: authDestroySpy,
          },
        },
        {
          provide: DataService,
          useValue: {
            orders$,
            deliveries$,
            availableMenu$,
            payments$,
            pendingCount$,
            get orders() {
              return orders$.value;
            },
            get deliveries() {
              return deliveries$.value;
            },
            get availableMenu() {
              return availableMenu$.value;
            },
            get payments() {
              return payments$.value;
            },
            get pendingCount() {
              return pendingCount$.value;
            },
            ngOnDestroy: dataDestroySpy,
          },
        },
        { provide: ThemeService, useValue: {} },
      ],
    });
  });

  it('computes activeOrders, kitchenQueue, and paidRevenue reactively', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(comp.activeOrders()).toBe(2);
    expect(comp.kitchenQueue().map((o) => o.id)).toEqual(['o1']);
    expect(comp.paidRevenue()).toBe(600);
    expect(comp.pendingCount()).toBe(2);
  });

  it('returns role-appropriate greetings, quick action links, dark-green page title class, and calls service ngOnDestroy', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(
      el.querySelector('h1')?.classList.contains('ui-page-title')
    ).toBeTrue();
    expect(comp.greeting()).toContain('business');
    expect(el.textContent).toContain('Dashboard');
    expect(el.textContent).toContain('Deliveries');

    isOwner$.next(false);
    isChef$.next(true);
    fixture.detectChanges();
    expect(comp.greeting()).toContain('kitchen');
    expect(el.textContent).not.toContain('Dashboard');
    expect(el.textContent).not.toContain('Deliveries');

    isChef$.next(false);
    isWaiter$.next(true);
    fixture.detectChanges();
    expect(comp.greeting()).toContain('Take orders');
    expect(el.textContent).toContain('Deliveries');

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
