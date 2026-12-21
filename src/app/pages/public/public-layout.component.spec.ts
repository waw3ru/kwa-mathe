import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { ThemeMode } from '../../services';
import { AuthService, DEFAULT_BRAND, ThemeService } from '../../services';
import { PublicLayoutComponent } from './public-layout.component';

describe('PublicLayoutComponent', () => {
  let isAuthenticated$: BehaviorSubject<boolean>;
  let settings$: BehaviorSubject<typeof DEFAULT_BRAND>;
  let mode$: BehaviorSubject<ThemeMode>;
  let authDestroySpy: jasmine.Spy;

  beforeEach(() => {
    isAuthenticated$ = new BehaviorSubject(false);
    settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });
    mode$ = new BehaviorSubject<ThemeMode>('light');
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');

    TestBed.configureTestingModule({
      imports: [PublicLayoutComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated$,
            get isAuthenticated() {
              return isAuthenticated$.value;
            },
            ngOnDestroy: authDestroySpy,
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
  });

  it('shows staff sign in for anonymous visitors and staff portal when authenticated', () => {
    const fixture = TestBed.createComponent(PublicLayoutComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Staff sign in');

    isAuthenticated$.next(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Staff portal');

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
  });
});
