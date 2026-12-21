import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import type { MenuItem } from '../../../common';
import { DataService, DEFAULT_BRAND, ThemeService } from '../../services';
import { MenuPrintComponent } from './menu-print.component';

describe('MenuPrintComponent', () => {
  let availableMenu$: BehaviorSubject<MenuItem[]>;
  let settings$: BehaviorSubject<typeof DEFAULT_BRAND>;
  let refreshAllSpy: jasmine.Spy;

  beforeEach(() => {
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
      {
        id: 'm2',
        name: 'Nyama',
        description: '',
        category: 'Mains',
        price: 800,
        available: true,
        chefName: 'C1',
      },
      {
        id: 'm3',
        name: 'Kachumbari',
        description: '',
        category: 'Sides',
        price: 80,
        available: true,
        chefName: 'C1',
      },
    ]);
    settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });
    refreshAllSpy = jasmine.createSpy('refreshAll').and.resolveTo();

    TestBed.configureTestingModule({
      imports: [MenuPrintComponent],
      providers: [
        {
          provide: DataService,
          useValue: {
            availableMenu$,
            get availableMenu() {
              return availableMenu$.value;
            },
            refreshAll: refreshAllSpy,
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
      ],
    });
  });

  it('refreshes data on creation, groups menu by category, and invokes window.print()', () => {
    const printSpy = spyOn(window, 'print');
    const fixture = TestBed.createComponent(MenuPrintComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(refreshAllSpy).toHaveBeenCalledTimes(1);
    expect(comp.groups()).toEqual([
      {
        name: 'Sides',
        items: [availableMenu$.value[0], availableMenu$.value[2]],
      },
      { name: 'Mains', items: [availableMenu$.value[1]] },
    ]);

    comp.print();
    expect(printSpy).toHaveBeenCalledTimes(1);
  });
});
