import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import type { Order } from '../../../common';
import { DataService, NotifyService } from '../../services';
import { KitchenComponent } from './kitchen.component';

describe('KitchenComponent', () => {
  let orders$: BehaviorSubject<Order[]>;
  let updateOrderStatusSpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;

  const pendingOrder: Order = {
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
  };

  const readyOrder: Order = {
    ...pendingOrder,
    id: 'o2',
    status: 'ready',
    etaMinutes: 5,
  };

  const completedOrder: Order = {
    ...pendingOrder,
    id: 'o3',
    status: 'completed',
  };

  beforeEach(() => {
    orders$ = new BehaviorSubject<Order[]>([
      pendingOrder,
      readyOrder,
      completedOrder,
    ]);
    updateOrderStatusSpy = jasmine
      .createSpy('updateOrderStatus')
      .and.resolveTo();
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');
    notifySpy = jasmine.createSpyObj('NotifyService', ['info']);

    TestBed.configureTestingModule({
      imports: [KitchenComponent],
      providers: [
        {
          provide: DataService,
          useValue: {
            orders$,
            get orders() {
              return orders$.value;
            },
            updateOrderStatus: updateOrderStatusSpy,
            ngOnDestroy: dataDestroySpy,
          },
        },
        { provide: NotifyService, useValue: notifySpy },
      ],
    });
  });

  it('filters active orders by tab and computes counts', () => {
    const comp = TestBed.createComponent(KitchenComponent).componentInstance;

    expect(comp.active().length).toBe(2);
    expect(comp.count('pending')).toBe(1);
    expect(comp.count('ready')).toBe(1);
    expect(comp.count('all')).toBe(2);
    expect(comp.filtered().map((o) => o.id)).toEqual(['o1']);

    comp.activeTab = 'all';
    expect(comp.filtered().length).toBe(2);
  });

  it('updates status and ETA (handling valid and invalid values)', async () => {
    const comp = TestBed.createComponent(KitchenComponent).componentInstance;

    await comp.setStatus(pendingOrder, 'preparing');
    expect(updateOrderStatusSpy).toHaveBeenCalledWith('o1', 'preparing', null);
    expect(notifySpy.info).toHaveBeenCalledWith('Order moved to preparing.');

    await comp.setEta(pendingOrder, 20);
    expect(updateOrderStatusSpy).toHaveBeenCalledWith('o1', 'pending', 20);

    await comp.setEta(readyOrder, '0');
    expect(updateOrderStatusSpy).toHaveBeenCalledWith('o2', 'ready', null);
  });

  it('uses dark-green page title class and calls data.ngOnDestroy on destroy', () => {
    const fixture = TestBed.createComponent(KitchenComponent);
    fixture.detectChanges();
    const h1 = fixture.nativeElement.querySelector('h1') as HTMLElement;
    expect(h1.classList.contains('ui-page-title')).toBeTrue();

    fixture.destroy();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
