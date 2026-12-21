import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import type { Feedback, Order } from '../../../common';
import { DataService, NotifyService } from '../../services';
import { FeedbackComponent } from './feedback.component';

describe('FeedbackComponent', () => {
  let orders$: BehaviorSubject<Order[]>;
  let feedback$: BehaviorSubject<Feedback[]>;
  let addFeedbackSpy: jasmine.Spy;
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
    feedback$ = new BehaviorSubject<Feedback[]>([
      {
        id: 'f1',
        orderId: 'o2',
        foodRating: 5,
        serviceRating: 4,
        chefName: 'C2',
        waiterName: 'W2',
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
    notifySpy = jasmine.createSpyObj('NotifyService', ['success']);

    TestBed.configureTestingModule({
      imports: [FeedbackComponent],
      providers: [
        {
          provide: DataService,
          useValue: {
            orders$,
            feedback$,
            get orders() {
              return orders$.value;
            },
            get feedback() {
              return feedback$.value;
            },
            addFeedback: addFeedbackSpy,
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

    comp.ratingFilter.set('5');
    expect(comp.filteredFeedback().map((f) => f.id)).toEqual(['f1']);
  });

  it('validates order selection and submits feedback', async () => {
    const comp = TestBed.createComponent(FeedbackComponent).componentInstance;

    await comp.submit();
    expect(comp.error()).toBe('Select an order.');

    comp.orderId = 'o2';
    comp.foodRating = 4;
    comp.serviceRating = 5;
    comp.comment = ' Great service ';
    await comp.submit();

    expect(addFeedbackSpy).toHaveBeenCalledWith({
      orderId: 'o2',
      foodRating: 4,
      serviceRating: 5,
      chefName: 'C2',
      waiterName: 'W2',
      comment: 'Great service',
    });
    expect(notifySpy.success).toHaveBeenCalledWith('Feedback saved.');
    expect(comp.orderId).toBe('');
    expect(comp.comment).toBe('');
  });
});
