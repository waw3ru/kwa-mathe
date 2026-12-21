import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { MenuItem } from '../../../common';
import {
  DataService,
  DEFAULT_BRAND,
  NotifyService,
  ThemeService,
} from '../../services';
import { PublicOrderComponent } from './public-order.component';

describe('PublicOrderComponent', () => {
  let availableMenu$: BehaviorSubject<MenuItem[]>;
  let settings$: BehaviorSubject<typeof DEFAULT_BRAND>;
  let placePublicOrderSpy: jasmine.Spy;
  let refreshAllSpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;

  const dish: MenuItem = {
    id: 'm1',
    name: 'Pilau',
    description: 'Spiced rice',
    category: 'Mains',
    price: 450,
    available: true,
    chefName: 'Chef A',
  };

  beforeEach(() => {
    availableMenu$ = new BehaviorSubject<MenuItem[]>([dish]);
    settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });
    placePublicOrderSpy = jasmine.createSpy('placePublicOrder').and.resolveTo({
      trackingCode: 'KM-PUB123',
      order: {
        id: 'o1',
        trackingCode: 'KM-PUB123',
      },
      delivery: null,
    });
    refreshAllSpy = jasmine.createSpy('refreshAll').and.resolveTo();
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');
    notifySpy = jasmine.createSpyObj('NotifyService', [
      'success',
      'error',
      'info',
    ]);

    TestBed.configureTestingModule({
      imports: [PublicOrderComponent],
      providers: [
        provideRouter([]),
        {
          provide: DataService,
          useValue: {
            availableMenu$,
            get availableMenu() {
              return availableMenu$.value;
            },
            refreshAll: refreshAllSpy,
            placePublicOrder: placePublicOrderSpy,
            getRecentPublicTrackingCodes: () => [],
            ngOnDestroy: dataDestroySpy,
          },
        },
        {
          provide: ThemeService,
          useValue: {
            settings$,
            get current() {
              return settings$.value;
            },
          },
        },
        { provide: NotifyService, useValue: notifySpy },
      ],
    });
  });

  it('adds items to cart, validates delivery checkout, submits order, and calls data.ngOnDestroy', async () => {
    const fixture = TestBed.createComponent(PublicOrderComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(refreshAllSpy).toHaveBeenCalled();
    expect(
      fixture.nativeElement
        .querySelector('h1')
        ?.classList.contains('ui-page-title')
    ).toBeTrue();

    await comp.submitOrder();
    expect(comp.error()).toBe('Please add at least one menu item.');

    comp.addToCart(dish);
    comp.addToCart(dish);
    expect(comp.cartCount()).toBe(2);
    expect(comp.cartTotal()).toBe(900);

    comp.customerName = 'Jane';
    comp.customerPhone = '0700000000';
    await comp.submitOrder();
    expect(comp.error()).toBe(
      'Delivery address is required for delivery orders.'
    );

    comp.deliveryAddress = 'Moi Ave';
    await comp.submitOrder();
    expect(placePublicOrderSpy).toHaveBeenCalled();
    expect(comp.confirmedCode()).toBe('KM-PUB123');
    expect(comp.cart().length).toBe(0);

    fixture.destroy();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
