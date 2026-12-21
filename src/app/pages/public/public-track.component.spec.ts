import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';

import type { PublicOrderTrace } from '../../../common';
import { DataService, NotifyService } from '../../services';
import { PublicTrackComponent } from './public-track.component';

describe('PublicTrackComponent', () => {
  let tracePublicOrderSpy: jasmine.Spy;
  let submitPublicFeedbackSpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;

  const sampleTrace: PublicOrderTrace = {
    order: {
      id: 'o1',
      tableNumber: 'DELIVERY',
      customerName: 'Jane',
      customerPhone: '0700',
      partySize: 1,
      items: [
        {
          menuItemId: 'm1',
          name: 'Nyama Choma',
          price: 900,
          quantity: 1,
          chefName: 'Chef A',
        },
      ],
      status: 'completed',
      etaMinutes: 20,
      waiterName: 'Online',
      chefName: 'Chef A',
      notes: '',
      orderType: 'delivery',
      trackingCode: 'KM-TRK123',
      createdAt: 1,
      updatedAt: 2,
    },
    delivery: {
      id: 'd1',
      orderId: 'o1',
      trackingCode: 'KM-TRK123',
      customerName: 'Jane',
      customerPhone: '0700',
      deliveryAddress: 'Kilimani',
      deliveryNotes: '',
      riderName: 'Rider Bob',
      riderPhone: '0722',
      status: 'delivered',
      etaMinutes: 15,
      deliveryFee: 200,
      currentLocation: 'Kilimani',
      trackingHistory: [
        {
          status: 'delivered',
          note: 'Delivered to gate',
          timestamp: 2,
        },
      ],
      dispatchedAt: 1,
      deliveredAt: 2,
      createdAt: 1,
      updatedAt: 2,
    },
    hasFeedback: false,
    total: 900,
  };

  beforeEach(() => {
    tracePublicOrderSpy = jasmine
      .createSpy('tracePublicOrder')
      .and.resolveTo(sampleTrace);
    submitPublicFeedbackSpy = jasmine
      .createSpy('submitPublicFeedback')
      .and.resolveTo();
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');
    notifySpy = jasmine.createSpyObj('NotifyService', [
      'success',
      'error',
      'info',
    ]);

    TestBed.configureTestingModule({
      imports: [PublicTrackComponent],
      providers: [
        provideRouter([]),
        {
          provide: DataService,
          useValue: {
            tracePublicOrder: tracePublicOrderSpy,
            submitPublicFeedback: submitPublicFeedbackSpy,
            getRecentPublicTrackingCodes: () => [],
            ngOnDestroy: dataDestroySpy,
          },
        },
        { provide: NotifyService, useValue: notifySpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (k: string) => (k === 'code' ? 'KM-TRK123' : null),
              },
              queryParamMap: {
                get: () => null,
              },
            },
          },
        },
      ],
    });
  });

  it('auto-loads order from route param, submits matched feedback, and calls data.ngOnDestroy', async () => {
    const fixture = TestBed.createComponent(PublicTrackComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));
    fixture.detectChanges();

    expect(tracePublicOrderSpy).toHaveBeenCalledWith('KM-TRK123');
    expect(comp.trace()?.delivery?.riderName).toBe('Rider Bob');
    expect(comp.canLeaveFeedback()).toBeTrue();
    expect(
      fixture.nativeElement
        .querySelector('h1')
        ?.classList.contains('ui-page-title')
    ).toBeTrue();

    comp.foodRating = 5;
    comp.serviceRating = 5;
    comp.deliveryRating = 4;
    comp.comment = 'Great delivery';
    await comp.submitFeedback();
    expect(submitPublicFeedbackSpy).toHaveBeenCalledWith({
      trackingCode: 'KM-TRK123',
      foodRating: 5,
      serviceRating: 5,
      deliveryRating: 4,
      comment: 'Great delivery',
    });
    expect(comp.feedbackSubmitted()).toBeTrue();

    fixture.destroy();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
