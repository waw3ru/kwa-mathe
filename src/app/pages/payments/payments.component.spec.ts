import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { Order, Payment } from '../../../common';
import {
  AuthService,
  DataService,
  DEFAULT_BRAND,
  NotifyService,
  ThemeService,
} from '../../services';
import { PaymentsComponent } from './payments.component';

describe('PaymentsComponent', () => {
  let orders$: BehaviorSubject<Order[]>;
  let payments$: BehaviorSubject<Payment[]>;
  let isOwner$: BehaviorSubject<boolean>;
  let authDestroySpy: jasmine.Spy;
  let dataStub: {
    orders$: BehaviorSubject<Order[]>;
    payments$: BehaviorSubject<Payment[]>;
    orders: Order[];
    payments: Payment[];
    orderTotal: (o: Order) => number;
    getOrder: (id: string) => Order | undefined;
    createPayment: jasmine.Spy;
    markPartPaid: jasmine.Spy;
    reconcilePayment: jasmine.Spy;
    ngOnDestroy: jasmine.Spy;
  };
  let notifySpy: jasmine.SpyObj<NotifyService>;

  const sampleOrder: Order = {
    id: 'o1',
    tableNumber: 'T1',
    customerName: '<script>Jane</script>',
    customerPhone: '0700',
    partySize: 2,
    items: [
      {
        menuItemId: 'm1',
        name: 'Nyama',
        price: 500,
        quantity: 2,
        chefName: 'C1',
      },
    ],
    status: 'served',
    etaMinutes: 10,
    waiterName: 'W1',
    chefName: 'C1',
    notes: '',
    createdAt: 1,
    updatedAt: 1,
  };

  const samplePayment: Payment = {
    id: 'p1',
    orderId: 'o1',
    mode: 'equal',
    total: 1000,
    createdAt: 1000,
    parts: [
      {
        id: 'pt1',
        paymentId: 'p1',
        orderId: 'o1',
        payerLabel: 'Person 1',
        amount: 500,
        method: 'cash',
        status: 'paid',
        reference: 'REF1',
        createdAt: 1000,
      },
      {
        id: 'pt2',
        paymentId: 'p1',
        orderId: 'o1',
        payerLabel: 'Person 2',
        amount: 500,
        method: 'mpesa',
        status: 'paid',
        reference: 'REF2',
        createdAt: 1000,
      },
    ],
  };

  beforeEach(() => {
    orders$ = new BehaviorSubject<Order[]>([sampleOrder]);
    payments$ = new BehaviorSubject<Payment[]>([samplePayment]);
    isOwner$ = new BehaviorSubject(true);
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');
    dataStub = {
      orders$,
      payments$,
      get orders() {
        return orders$.value;
      },
      get payments() {
        return payments$.value;
      },
      orderTotal: (o: Order) =>
        o.items.reduce((s, i) => s + i.price * i.quantity, 0),
      getOrder: (id: string) => orders$.value.find((o) => o.id === id),
      createPayment: jasmine.createSpy('createPayment').and.resolveTo(),
      markPartPaid: jasmine.createSpy('markPartPaid').and.resolveTo(),
      reconcilePayment: jasmine.createSpy('reconcilePayment').and.resolveTo(),
      ngOnDestroy: jasmine.createSpy('dataNgOnDestroy'),
    };
    notifySpy = jasmine.createSpyObj('NotifyService', ['success', 'error']);

    TestBed.configureTestingModule({
      imports: [PaymentsComponent],
      providers: [
        { provide: DataService, useValue: dataStub },
        {
          provide: AuthService,
          useValue: {
            isOwner$,
            displayName: 'W1',
            get isOwner() {
              return isOwner$.value;
            },
            ngOnDestroy: authDestroySpy,
          },
        },
        { provide: ThemeService, useValue: { current: { ...DEFAULT_BRAND } } },
        { provide: NotifyService, useValue: notifySpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (k: string) => (k === 'orderId' ? 'o1' : null),
              },
            },
          },
        },
      ],
    });
  });

  it('initializes selectedOrderId from route query param and splits contributions', () => {
    const comp = TestBed.createComponent(PaymentsComponent).componentInstance;

    expect(comp.selectedOrderId).toBe('o1');
    comp.setMode('per-contribution');
    expect(comp.contributions.length).toBe(2);
    expect(comp.contributionTotal()).toBe(1000);

    comp.setMethod('mpesa');
    comp.addContribution();
    expect(comp.contributions.length).toBe(3);
    comp.setContributionMethod(comp.contributions[2], 'card');
    expect(comp.contributions[2].method).toBe('card');
    comp.removeContribution(2);
    expect(comp.contributions.length).toBe(2);
  });

  it('validates contributions and creates payment', async () => {
    const comp = TestBed.createComponent(PaymentsComponent).componentInstance;

    comp.setMode('per-contribution');
    comp.contributions[0].amount = 200;
    await comp.createPayment();
    expect(comp.error()).toBe('Contributions must add up to the order total.');

    comp.contributions[0].amount = 1000;
    comp.contributions[1].amount = 0;
    await comp.createPayment();
    expect(comp.error()).toBe('Each contribution must be greater than 0.');

    comp.contributions[0].amount = 400;
    comp.contributions[1].amount = 600;
    await comp.createPayment();
    expect(dataStub.createPayment).toHaveBeenCalled();
    expect(notifySpy.success).toHaveBeenCalledWith('Payment created.');
  });

  it('marks part paid, reconciles, and computes payment helpers', async () => {
    const comp = TestBed.createComponent(PaymentsComponent).componentInstance;

    expect(comp.canReconcile(samplePayment)).toBeTrue();
    expect(comp.paidAmount(samplePayment)).toBe(1000);
    expect(comp.paymentStatus(samplePayment)).toBe('paid');
    expect(comp.labelFor('mpesa')).toBe('M-Pesa');

    comp.refs['pt1'] = 'CUSTOM-REF';
    await comp.markPaid('p1', 'pt1');
    expect(dataStub.markPartPaid).toHaveBeenCalledWith(
      'p1',
      'pt1',
      'CUSTOM-REF'
    );

    await comp.reconcile('p1');
    expect(dataStub.reconcilePayment).toHaveBeenCalledWith('p1');
  });

  it('prints escaped HTML receipt in single and separate modes', () => {
    const writeSpy = jasmine.createSpy('write');
    const closeSpy = jasmine.createSpy('close');
    spyOn(window, 'open').and.returnValue({
      document: { write: writeSpy, close: closeSpy },
    } as unknown as Window);

    const comp = TestBed.createComponent(PaymentsComponent).componentInstance;
    comp.printReceipt(samplePayment, 'one');
    let html = writeSpy.calls.mostRecent().args[0] as string;
    expect(html).toContain('&lt;script&gt;Jane&lt;/script&gt;');
    expect(html).not.toContain('<script>Jane</script>');
    expect(closeSpy).toHaveBeenCalledTimes(1);

    comp.printReceipt(samplePayment, 'separate');
    html = writeSpy.calls.mostRecent().args[0] as string;
    expect(html).toContain('Receipt (Split) - Person 1');
    expect(html).toContain('Receipt (Split) - Person 2');
  });

  it('scopes waiter payments to own/unassigned orders and calls service ngOnDestroy', () => {
    isOwner$.next(false);
    orders$.next([
      sampleOrder,
      { ...sampleOrder, id: 'o2', waiterName: 'Other' },
    ]);
    payments$.next([
      samplePayment,
      { ...samplePayment, id: 'p2', orderId: 'o2' },
    ]);

    const fixture = TestBed.createComponent(PaymentsComponent);
    fixture.detectChanges();
    expect(
      fixture.componentInstance.visiblePayments().map((p) => p.id)
    ).toEqual(['p1']);
    expect(
      fixture.nativeElement
        .querySelector('h1')
        ?.classList.contains('ui-page-title')
    ).toBeTrue();

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
    expect(dataStub.ngOnDestroy).toHaveBeenCalled();
  });
});
