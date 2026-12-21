import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import type { Delivery, Feedback, Order } from '../../../common';
import { AuthService, DataService, NotifyService } from '../../services';
import { DeliveriesComponent } from './deliveries.component';

describe('DeliveriesComponent', () => {
  let orders$: BehaviorSubject<Order[]>;
  let deliveries$: BehaviorSubject<Delivery[]>;
  let feedback$: BehaviorSubject<Feedback[]>;
  let isOwner$: BehaviorSubject<boolean>;
  let createDeliverySpy: jasmine.Spy;
  let updateDeliverySpy: jasmine.Spy;
  let addFeedbackSpy: jasmine.Spy;
  let authDestroySpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;

  const sampleOrder: Order = {
    id: 'o1',
    tableNumber: 'DELIVERY',
    customerName: 'Jane',
    customerPhone: '0700000000',
    partySize: 1,
    items: [],
    status: 'ready',
    etaMinutes: 20,
    waiterName: 'Alice',
    chefName: 'Chef A',
    notes: '',
    orderType: 'delivery',
    trackingCode: 'KM-ABC123',
    deliveryAddress: 'Kilimani, Nairobi',
    createdAt: 1,
    updatedAt: 1,
  };

  const sampleDelivery: Delivery = {
    id: 'd1',
    orderId: 'o2',
    trackingCode: 'KM-XYZ999',
    customerName: 'Bob',
    customerPhone: '0711111111',
    deliveryAddress: 'Westlands',
    deliveryNotes: 'Gate 3',
    riderName: 'Rider 1',
    riderPhone: '0722222222',
    status: 'delivered',
    etaMinutes: 15,
    deliveryFee: 250,
    currentLocation: 'Westlands',
    trackingHistory: [],
    dispatchedAt: 1,
    deliveredAt: 2,
    createdAt: 1,
    updatedAt: 2,
  };

  beforeEach(() => {
    orders$ = new BehaviorSubject<Order[]>([
      sampleOrder,
      { ...sampleOrder, id: 'o2', trackingCode: 'KM-XYZ999' },
    ]);
    deliveries$ = new BehaviorSubject<Delivery[]>([sampleDelivery]);
    feedback$ = new BehaviorSubject<Feedback[]>([]);
    isOwner$ = new BehaviorSubject(true);
    createDeliverySpy = jasmine.createSpy('createDelivery').and.resolveTo();
    updateDeliverySpy = jasmine.createSpy('updateDelivery').and.resolveTo();
    addFeedbackSpy = jasmine.createSpy('addFeedback').and.resolveTo();
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');
    notifySpy = jasmine.createSpyObj('NotifyService', [
      'success',
      'error',
      'info',
    ]);

    TestBed.configureTestingModule({
      imports: [DeliveriesComponent],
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
            createDelivery: createDeliverySpy,
            updateDelivery: updateDeliverySpy,
            addFeedback: addFeedbackSpy,
            getOrder: (id: string) => orders$.value.find((o) => o.id === id),
            feedbackForDelivery: (id: string) =>
              feedback$.value.find((f) => f.deliveryId === id),
            ngOnDestroy: dataDestroySpy,
          },
        },
        {
          provide: AuthService,
          useValue: {
            isOwner$,
            get isOwner() {
              return isOwner$.value;
            },
            ngOnDestroy: authDestroySpy,
          },
        },
        { provide: NotifyService, useValue: notifySpy },
      ],
    });
  });

  it('creates a delivery for an eligible order and validates address', async () => {
    const fixture = TestBed.createComponent(DeliveriesComponent);
    const comp = fixture.componentInstance;

    expect(comp.eligibleOrders().map((o) => o.id)).toEqual(['o1']);
    comp.onOrderSelected('o1');
    expect(comp.form.deliveryAddress).toBe('Kilimani, Nairobi');

    comp.form.deliveryAddress = '   ';
    await comp.createDelivery();
    expect(comp.error()).toBe('Delivery address is required.');

    comp.form.deliveryAddress = 'Kilimani Rd';
    comp.form.riderName = 'Rider Sam';
    comp.form.deliveryFee = 200;
    await comp.createDelivery();
    expect(createDeliverySpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        order: sampleOrder,
        deliveryAddress: 'Kilimani Rd',
        riderName: 'Rider Sam',
        deliveryFee: 200,
      })
    );
    expect(notifySpy.success).toHaveBeenCalledWith('Delivery created.');
  });

  it('updates tracking details, collects matched delivery feedback, and cleans up services', async () => {
    const fixture = TestBed.createComponent(DeliveriesComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(
      fixture.nativeElement
        .querySelector('h1')
        ?.classList.contains('ui-page-title')
    ).toBeTrue();

    comp.toggleDetails(sampleDelivery);
    comp.draftFor(sampleDelivery).currentLocation = 'Near Sarit';
    comp.draftFor(sampleDelivery).note = 'Arriving';
    await comp.saveTrackingUpdate(sampleDelivery);
    expect(updateDeliverySpy).toHaveBeenCalledWith(
      'd1',
      jasmine.objectContaining({
        currentLocation: 'Near Sarit',
        note: 'Arriving',
      })
    );

    comp.openFeedbackForm('d1');
    comp.feedbackDraftFor('d1').foodRating = 5;
    comp.feedbackDraftFor('d1').serviceRating = 4;
    comp.feedbackDraftFor('d1').deliveryRating = 5;
    comp.feedbackDraftFor('d1').comment = 'Very fast';
    await comp.submitDeliveryFeedback(sampleDelivery);
    expect(addFeedbackSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        orderId: 'o2',
        deliveryId: 'd1',
        deliveryRating: 5,
        riderName: 'Rider 1',
        comment: 'Very fast',
      })
    );

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
