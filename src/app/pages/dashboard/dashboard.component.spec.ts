import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import type { Feedback, Order, Payment } from '../../../common';
import { DataService, ThemeService } from '../../services';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  let orders$: BehaviorSubject<Order[]>;
  let payments$: BehaviorSubject<Payment[]>;
  let feedback$: BehaviorSubject<Feedback[]>;

  beforeEach(() => {
    orders$ = new BehaviorSubject<Order[]>([
      {
        id: 'o1',
        tableNumber: 'T1',
        customerName: 'A',
        customerPhone: '',
        partySize: 1,
        items: [
          {
            menuItemId: 'm1',
            name: 'Nyama',
            price: 500,
            quantity: 2,
            chefName: 'C1',
          },
        ],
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
        customerName: 'B',
        customerPhone: '',
        partySize: 1,
        items: [
          {
            menuItemId: 'm1',
            name: 'Nyama',
            price: 500,
            quantity: 5,
            chefName: 'C1',
          },
        ],
        status: 'cancelled',
        etaMinutes: null,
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
        items: [
          {
            menuItemId: 'm2',
            name: 'Ugali',
            price: 100,
            quantity: 3,
            chefName: 'C1',
          },
        ],
        status: 'completed',
        etaMinutes: null,
        waiterName: 'W1',
        chefName: 'C1',
        notes: '',
        createdAt: 3,
        updatedAt: 3,
      },
    ]);

    payments$ = new BehaviorSubject<Payment[]>([
      {
        id: 'p1',
        orderId: 'o3',
        mode: 'equal',
        total: 1000,
        createdAt: 1,
        parts: [
          {
            id: 'pt1',
            paymentId: 'p1',
            orderId: 'o3',
            payerLabel: 'A',
            amount: 300,
            method: 'cash',
            status: 'paid',
            reference: '',
            createdAt: 1,
          },
          {
            id: 'pt2',
            paymentId: 'p1',
            orderId: 'o3',
            payerLabel: 'B',
            amount: 200,
            method: 'cash',
            status: 'reconciled',
            reference: '',
            createdAt: 1,
          },
          {
            id: 'pt3',
            paymentId: 'p1',
            orderId: 'o3',
            payerLabel: 'C',
            amount: 400,
            method: 'mpesa',
            status: 'pending',
            reference: '',
            createdAt: 1,
          },
          {
            id: 'pt4',
            paymentId: 'p1',
            orderId: 'o3',
            payerLabel: 'D',
            amount: 100,
            method: 'card',
            status: 'failed',
            reference: '',
            createdAt: 1,
          },
        ],
      },
    ]);

    feedback$ = new BehaviorSubject<Feedback[]>([
      {
        id: 'f1',
        orderId: 'o3',
        foodRating: 5,
        serviceRating: 4,
        chefName: 'C1',
        waiterName: 'W1',
        comment: '',
        createdAt: 1,
      },
      {
        id: 'f2',
        orderId: 'o3',
        foodRating: 3,
        serviceRating: 2,
        chefName: 'C1',
        waiterName: 'W1',
        comment: '',
        createdAt: 2,
      },
    ]);

    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        {
          provide: DataService,
          useValue: {
            orders$,
            payments$,
            feedback$,
            get orders() {
              return orders$.value;
            },
            get payments() {
              return payments$.value;
            },
            get feedback() {
              return feedback$.value;
            },
            orderTotal: (o: Order) =>
              o.items.reduce((s, i) => s + i.price * i.quantity, 0),
          },
        },
        { provide: ThemeService, useValue: {} },
      ],
    });
  });

  it('computes KPIs, chart datasets, topItems (excluding cancelled), and status counts', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    const comp = fixture.componentInstance;

    expect(comp.totalOrders()).toBe(3);
    expect(comp.activeOrders()).toBe(1);
    expect(comp.feedbackCount()).toBe(2);
    expect(comp.avgFood()).toBe(4);
    expect(comp.avgService()).toBe(3);
    expect(comp.paidRevenue()).toBe(500);
    expect(comp.unpaidRevenue()).toBe(400);
    expect(comp.revenueDistribution().datasets[0].data).toEqual([
      300, 200, 400, 100,
    ]);
    expect(comp.orderStatusDistribution().datasets[0].data).toEqual([
      1, 0, 0, 0, 1, 1,
    ]);
    expect(comp.topItems()).toEqual([
      { name: 'Ugali', quantity: 3, revenue: 300 },
      { name: 'Nyama', quantity: 2, revenue: 1000 },
    ]);
    expect(comp.recentOrders().length).toBe(3);
    expect(comp.statusCount('cancelled')).toBe(1);
  });
});
