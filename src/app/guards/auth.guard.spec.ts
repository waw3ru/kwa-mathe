import { TestBed } from '@angular/core/testing';
import type {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
} from '@angular/router';
import { provideRouter, Router, UrlTree } from '@angular/router';

import type { AppRole } from '../services/auth.service';
import { AuthService } from '../services/auth.service';
import {
  authGuard,
  guestGuard,
  passwordSetGuard,
  roleGuard,
  rootRedirectGuard,
} from './auth.guard';

describe('auth guards', () => {
  let router: Router;
  let authStub: {
    init: jasmine.Spy;
    user: { id: string } | null;
    role: AppRole;
    mustSetPassword: boolean;
  };
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;

  beforeEach(() => {
    authStub = {
      init: jasmine.createSpy('init').and.resolveTo(),
      user: null,
      role: 'owner',
      mustSetPassword: false,
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authStub },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('authGuard awaits init, allows authenticated user, redirects guest to /login', async () => {
    const guestResult = await TestBed.runInInjectionContext(() =>
      authGuard(route, state)
    );
    expect(authStub.init).toHaveBeenCalled();
    expect(guestResult instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(guestResult as UrlTree)).toBe('/login');

    authStub.user = { id: 'u1' };
    const authResult = await TestBed.runInInjectionContext(() =>
      authGuard(route, state)
    );
    expect(authResult).toBeTrue();
  });

  it('rootRedirectGuard sends anonymous to /order, mustSetPassword to /set-password, and staff to /home', async () => {
    const anonResult = await TestBed.runInInjectionContext(() =>
      rootRedirectGuard(route, state)
    );
    expect(router.serializeUrl(anonResult as UrlTree)).toBe('/order');

    authStub.user = { id: 'u1' };
    authStub.mustSetPassword = true;
    const pwResult = await TestBed.runInInjectionContext(() =>
      rootRedirectGuard(route, state)
    );
    expect(router.serializeUrl(pwResult as UrlTree)).toBe('/set-password');

    authStub.mustSetPassword = false;
    const staffResult = await TestBed.runInInjectionContext(() =>
      rootRedirectGuard(route, state)
    );
    expect(router.serializeUrl(staffResult as UrlTree)).toBe('/home');
  });

  it('guestGuard awaits init, allows guest, redirects authenticated user to /home', async () => {
    const guestResult = await TestBed.runInInjectionContext(() =>
      guestGuard(route, state)
    );
    expect(authStub.init).toHaveBeenCalled();
    expect(guestResult).toBeTrue();

    authStub.user = { id: 'u1' };
    const authResult = await TestBed.runInInjectionContext(() =>
      guestGuard(route, state)
    );
    expect(authResult instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(authResult as UrlTree)).toBe('/home');
  });

  it('roleGuard checks authentication and allowed roles', async () => {
    const ownerOrChef = roleGuard(['owner', 'chef']);

    const unauth = await TestBed.runInInjectionContext(() =>
      ownerOrChef(route, state)
    );
    expect(router.serializeUrl(unauth as UrlTree)).toBe('/login');

    authStub.user = { id: 'u1' };
    authStub.role = 'waiter';
    const forbidden = await TestBed.runInInjectionContext(() =>
      ownerOrChef(route, state)
    );
    expect(router.serializeUrl(forbidden as UrlTree)).toBe('/home');

    authStub.role = 'chef';
    const allowed = await TestBed.runInInjectionContext(() =>
      ownerOrChef(route, state)
    );
    expect(allowed).toBeTrue();
  });

  it('passwordSetGuard enforces login and password change', async () => {
    const unauth = await TestBed.runInInjectionContext(() =>
      passwordSetGuard(route, state)
    );
    expect(router.serializeUrl(unauth as UrlTree)).toBe('/login');

    authStub.user = { id: 'u1' };
    authStub.mustSetPassword = true;
    const mustSet = await TestBed.runInInjectionContext(() =>
      passwordSetGuard(route, state)
    );
    expect(router.serializeUrl(mustSet as UrlTree)).toBe('/set-password');

    authStub.mustSetPassword = false;
    const ok = await TestBed.runInInjectionContext(() =>
      passwordSetGuard(route, state)
    );
    expect(ok).toBeTrue();
  });
});
