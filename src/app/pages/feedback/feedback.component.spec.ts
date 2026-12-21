import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import type { Delivery, Feedback, Order } from '../../../common';
import { DataService, NotifyService } from '../../services';
import { FeedbackComponent } from './feedback.component';

describe('FeedbackComponent', () => {
  let orders$: BehaviorSubject<Order[]>;
  let deliveries$: BehaviorSubject<Delivery[]>;
  let feedback$: BehaviorSubject<Feedback[]>;
  let addFeedbackSpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;

  beforeEach(() => {
    orders$ = new BehaviorSubject<Order[]>([
      {
        id: 'o1',
        tableNumber: 'T1',
        customerName: 'A',
        customerPhone: '',
        partySize: 1,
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
        customerName: 'B',
        customerPhone: '',
        partySize: 2,
        items: [],
        status: 'served',
        etaMinutes: null,
        waiterName: 'W2',
        chefName: 'C2',
        notes: '',
        createdAt: 2,
        updatedAt: 2,
      },
    ]);
    deliveries$ = new BehaviorSubject<Delivery[]>([
      {
        id: 'd1',
        orderId: 'o2',
        trackingCode: 'KM-DEL222',
        customerName: 'B',
        customerPhone: '0700',
        deliveryAddress: 'Nairobi',
        deliveryNotes: '',
        riderName: 'Rider Bob',
        riderPhone: '0711',
        status: 'delivered',
        etaMinutes: 20,
        deliveryFee: 200,
        currentLocation: 'Delivered',
        trackingHistory: [],
        dispatchedAt: 1,
        deliveredAt: 2,
        createdAt: 1,
        updatedAt: 2,
      },
    ]);
    feedback$ = new BehaviorSubject<Feedback[]>([
      {
        id: 'f1',
        orderId: 'o2',
        deliveryId: 'd1',
        foodRating: 5,
        serviceRating: 4,
        deliveryRating: 5,
        chefName: 'C2',
        waiterName: 'W2',
        riderName: 'Rider Bob',
        comment: 'Nice',
        createdAt: 1,
      },
      {
        id: 'f2',
        orderId: 'o2',
        foodRating: 3,
        serviceRating: 2,
        chefName: 'C2',
        waiterName: 'W2',
        comment: 'Okay',
        createdAt: 2,
      },
    ]);
    addFeedbackSpy = jasmine.createSpy('addFeedback').and.resolveTo();
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');
    notifySpy = jasmine.createSpyObj('NotifyService', ['success']);

    TestBed.configureTestingModule({
      imports: [FeedbackComponent],
      providers: [
        {
          provide: DataService,
          useValue: {
            orders$,
            deliveries$,
            feedback$,
            get orders() {
              return orders$.value;
            },
            get deliveries() {
              return deliveries$.value;
            },
            get feedback() {
              return feedback$.value;
            },
            addFeedback: addFeedbackSpy,
            ngOnDestroy: dataDestroySpy,
          },
        },
        { provide: NotifyService, useValue: notifySpy },
      ],
    });
  });

  it('filters eligible orders, filters feedback by rating, and averages ratings', () => {
    const comp = TestBed.createComponent(FeedbackComponent).componentInstance;

    expect(comp.eligibleOrders().map((o) => o.id)).toEqual(['o2']);
    expect(comp.avgFood()).toBe('4.0');
    expect(comp.avgService()).toBe('3.0');
    expect(comp.avgDelivery()).toBe('5.0');

    comp.ratingFilter.set('5');
    expect(comp.filteredFeedback().map((f) => f.id)).toEqual(['f1']);
  });

  it('validates order selection, submits delivery-matched feedback, and calls data.ngOnDestroy', async () => {
    const fixture = TestBed.createComponent(FeedbackComponent);
    const comp = fixture.componentInstance;

    await comp.submit();
    expect(comp.error()).toBe('Select an order.');

    comp.orderId = 'o2';
    comp.foodRating = 4;
    comp.serviceRating = 5;
    comp.deliveryRating = 4;
    comp.comment = ' Great service ';
    await comp.submit();

    expect(addFeedbackSpy).toHaveBeenCalledWith({
      orderId: 'o2',
      deliveryId: 'd1',
      deliveryRating: 4,
      riderName: 'Rider Bob',
      foodRating: 4,
      serviceRating: 5,
      chefName: 'C2',
      waiterName: 'W2',
      comment: 'Great service',
      source: 'staff',
    });
    expect(notifySpy.success).toHaveBeenCalledWith('Feedback saved.');
    expect(comp.orderId).toBe('');
    expect(comp.comment).toBe('');

    fixture.destroy();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
