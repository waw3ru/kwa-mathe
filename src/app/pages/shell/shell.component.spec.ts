import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { AppRole, Notice, ThemeMode } from '../../services';
import {
  AuthService,
  DataService,
  DEFAULT_BRAND,
  NotifyService,
  ThemeService,
} from '../../services';
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  let role$: BehaviorSubject<AppRole>;
  let displayName$: BehaviorSubject<string>;
  let settings$: BehaviorSubject<typeof DEFAULT_BRAND>;
  let mode$: BehaviorSubject<ThemeMode>;
  let online$: BehaviorSubject<boolean>;
  let pendingCount$: BehaviorSubject<number>;
  let notices$: BehaviorSubject<Notice[]>;
  let callOrder: string[];
  let signOutSpy: jasmine.Spy;
  let clearPrivateDataSpy: jasmine.Spy;
  let authDestroySpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let router: Router;

  beforeEach(() => {
    callOrder = [];
    role$ = new BehaviorSubject<AppRole>('owner');
    displayName$ = new BehaviorSubject('Alice');
    settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });
    mode$ = new BehaviorSubject<ThemeMode>('light');
    online$ = new BehaviorSubject(true);
    pendingCount$ = new BehaviorSubject(0);
    notices$ = new BehaviorSubject<Notice[]>([]);
    signOutSpy = jasmine.createSpy('signOut').and.resolveTo();
    clearPrivateDataSpy = jasmine.createSpy('clearPrivateData');
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');

    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            role$,
            displayName$,
            get role() {
              return role$.value;
            },
            get displayName() {
              return displayName$.value;
            },
            init: jasmine.createSpy('init').and.callFake(async () => {
              callOrder.push('auth.init');
            }),
            signOut: signOutSpy,
            ngOnDestroy: authDestroySpy,
          },
        },
        {
          provide: DataService,
          useValue: {
            online$,
            pendingCount$,
            get online() {
              return online$.value;
            },
            get pendingCount() {
              return pendingCount$.value;
            },
            refreshAll: jasmine
              .createSpy('refreshAll')
              .and.callFake(async () => {
                callOrder.push('data.refreshAll');
              }),
            clearPrivateData: clearPrivateDataSpy,
            ngOnDestroy: dataDestroySpy,
          },
        },
        {
          provide: NotifyService,
          useValue: {
            notices$,
            get notices() {
              return notices$.value;
            },
            clear: jasmine.createSpy('clear'),
            dismiss: jasmine.createSpy('dismiss'),
          },
        },
        {
          provide: ThemeService,
          useValue: {
            settings$,
            mode$,
            get current() {
              return settings$.value;
            },
            get mode() {
              return mode$.value;
            },
            toggleMode: jasmine.createSpy('toggleMode'),
          },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('bootstraps auth.init() before data.refreshAll()', async () => {
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));

    expect(callOrder).toEqual(['auth.init', 'data.refreshAll']);
  });

  it('reactively filters navItems by role$', () => {
    const fixture = TestBed.createComponent(ShellComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(comp.navItems().length).toBe(9);
    expect(comp.navItems().map((i) => i.path)).toContain('/deliveries');

    role$.next('waiter');
    fixture.detectChanges();
    expect(comp.navItems().map((i) => i.path)).toEqual([
      '/home',
      '/orders',
      '/deliveries',
      '/menu',
      '/payments',
    ]);

    role$.next('chef');
    fixture.detectChanges();
    expect(comp.navItems().map((i) => i.path)).toEqual([
      '/home',
      '/kitchen',
      '/menu',
    ]);
  });

  it('computes initials, toggles sidebar and notices, clears private data on logout, and calls service ngOnDestroy', async () => {
    const navSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(ShellComponent);
    const comp = fixture.componentInstance;

    expect(comp.initials()).toBe('KM');
    settings$.next({ ...DEFAULT_BRAND, brandName: 'Savanna Grill Bistro' });
    fixture.detectChanges();
    expect(comp.initials()).toBe('SG');

    expect(comp.sidebarExpanded()).toBeTrue();
    comp.toggleSidebar();
    expect(comp.sidebarExpanded()).toBeFalse();

    expect(comp.showNotices()).toBeFalse();
    comp.toggleNotices();
    expect(comp.showNotices()).toBeTrue();

    await comp.logout();
    expect(clearPrivateDataSpy).toHaveBeenCalled();
    expect(signOutSpy).toHaveBeenCalled();
    expect(navSpy).toHaveBeenCalledWith('/login');

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
