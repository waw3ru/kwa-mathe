import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { ThemeMode } from '../../services';
import { AuthService, DEFAULT_BRAND, ThemeService } from '../../services';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let router: Router;
  let authStub: {
    signIn: jasmine.Spy;
    mustSetPassword: boolean;
    ngOnDestroy: jasmine.Spy;
  };
  let settings$: BehaviorSubject<typeof DEFAULT_BRAND>;
  let mode$: BehaviorSubject<ThemeMode>;

  beforeEach(() => {
    authStub = {
      signIn: jasmine.createSpy('signIn').and.resolveTo(),
      mustSetPassword: false,
      ngOnDestroy: jasmine.createSpy('authNgOnDestroy'),
    };
    settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });
    mode$ = new BehaviorSubject<ThemeMode>('light');

    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authStub },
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

  it('validates email and password before signing in', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const comp = fixture.componentInstance;

    await comp.submit();
    expect(comp.error()).toBe('Email and password are required.');
    expect(authStub.signIn).not.toHaveBeenCalled();
  });

  it('navigates to /home after normal sign in', async () => {
    const navSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(LoginComponent);
    const comp = fixture.componentInstance;
    comp.email = ' owner@example.com ';
    comp.password = 'secret';

    await comp.submit();
    expect(authStub.signIn).toHaveBeenCalledWith('owner@example.com', 'secret');
    expect(navSpy).toHaveBeenCalledWith('/home');
    expect(comp.loading()).toBeFalse();
  });

  it('navigates to /set-password when mustSetPassword is true', async () => {
    authStub.mustSetPassword = true;
    const navSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const fixture = TestBed.createComponent(LoginComponent);
    const comp = fixture.componentInstance;
    comp.email = 'staff@example.com';
    comp.password = 'temp';

    await comp.submit();
    expect(navSpy).toHaveBeenCalledWith('/set-password');
  });

  it('displays error message when signIn fails', async () => {
    authStub.signIn.and.rejectWith(new Error('Invalid credentials'));
    const fixture = TestBed.createComponent(LoginComponent);
    const comp = fixture.componentInstance;
    comp.email = 'bad@example.com';
    comp.password = 'wrong';

    await comp.submit();
    expect(comp.error()).toBe('Invalid credentials');
    expect(comp.loading()).toBeFalse();
  });

  it('renders prominent Order online and Track order buttons, dark-green title, and calls auth.ngOnDestroy', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(
      el.querySelector('h1')?.classList.contains('ui-page-title')
    ).toBeTrue();
    const orderLink = el.querySelector('a[href="/order"]');
    const trackLink = el.querySelector('a[href="/track"]');
    expect(orderLink?.textContent).toContain('Order online');
    expect(orderLink?.classList.contains('ui-btn')).toBeTrue();
    expect(trackLink?.textContent).toContain('Track order');
    expect(trackLink?.classList.contains('ui-btn-secondary')).toBeTrue();

    fixture.destroy();
    expect(authStub.ngOnDestroy).toHaveBeenCalled();
  });
});
