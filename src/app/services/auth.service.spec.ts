import { TestBed } from '@angular/core/testing';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';

import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'owner@example.com',
    app_metadata: {},
    user_metadata: { name: 'Alice Owner' },
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as User;
}

function makeSession(user: User, overrides: Partial<Session> = {}): Session {
  return {
    access_token: 'tok-123',
    refresh_token: 'ref-123',
    expires_in: 3600,
    token_type: 'bearer',
    user,
    ...overrides,
  } as Session;
}

describe('AuthService', () => {
  let service: AuthService;
  let unsubscribeSpy: jasmine.Spy;
  let authStateCallback:
    | ((event: AuthChangeEvent, session: Session | null) => void)
    | null;
  let mockAuth: {
    getSession: jasmine.Spy;
    getUser: jasmine.Spy;
    onAuthStateChange: jasmine.Spy;
    signInWithPassword: jasmine.Spy;
    signOut: jasmine.Spy;
    updateUser: jasmine.Spy;
  };

  beforeEach(() => {
    unsubscribeSpy = jasmine.createSpy('unsubscribe');
    authStateCallback = null;
    mockAuth = {
      getSession: jasmine
        .createSpy('getSession')
        .and.resolveTo({ data: { session: null }, error: null }),
      getUser: jasmine
        .createSpy('getUser')
        .and.resolveTo({ data: { user: null }, error: null }),
      onAuthStateChange: jasmine
        .createSpy('onAuthStateChange')
        .and.callFake((cb) => {
          authStateCallback = cb;
          return { data: { subscription: { unsubscribe: unsubscribeSpy } } };
        }),
      signInWithPassword: jasmine.createSpy('signInWithPassword'),
      signOut: jasmine.createSpy('signOut').and.resolveTo({ error: null }),
      updateUser: jasmine.createSpy('updateUser'),
    };

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        {
          provide: SupabaseService,
          useValue: { client: { auth: mockAuth } },
        },
      ],
    });

    service = TestBed.inject(AuthService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('deduplicates init() and registers only one auth listener', async () => {
    await Promise.all([service.init(), service.init(), service.init()]);

    expect(mockAuth.onAuthStateChange).toHaveBeenCalledTimes(1);
    expect(mockAuth.getSession).toHaveBeenCalledTimes(1);
    expect(service.ready).toBeTrue();
  });

  it('unauthenticated state reports role as anonymous and isOwner/isChef/isWaiter as false', async () => {
    await service.init();

    expect(service.user).toBeNull();
    expect(service.session).toBeNull();
    expect(service.role).toBe('anonymous');
    expect(service.isAnonymous).toBeTrue();
    expect(service.isAuthenticated).toBeFalse();
    expect(service.isOwner).toBeFalse();
    expect(service.isChef).toBeFalse();
    expect(service.isWaiter).toBeFalse();
    expect(service.displayName).toBe('User');
    expect(service.mustSetPassword).toBeFalse();
    expect(service.accessToken).toBeNull();

    const ownerValues: boolean[] = [];
    const sub = service.isOwner$.subscribe((v) => ownerValues.push(v));
    expect(ownerValues).toEqual([false]);
    sub.unsubscribe();
  });

  it('fails closed to anonymous when user has an unknown role', async () => {
    await service.init();
    const unknownUser = makeUser({
      app_metadata: { role: 'contractor' },
    });
    authStateCallback?.('SIGNED_IN', makeSession(unknownUser));

    expect(service.role).toBe('anonymous');
    expect(service.isAnonymous).toBeTrue();
    expect(service.isAuthenticated).toBeFalse();
    expect(service.isOwner).toBeFalse();
  });

  it('updates observables and getters on auth state change', async () => {
    await service.init();

    const roles: string[] = [];
    const names: string[] = [];
    const pwFlags: boolean[] = [];
    const subRole = service.role$.subscribe((r) => roles.push(r));
    const subName = service.displayName$.subscribe((n) => names.push(n));
    const subPw = service.mustSetPassword$.subscribe((f) => pwFlags.push(f));

    const chefUser = makeUser({
      email: 'chef@example.com',
      app_metadata: { role: 'chef' },
      user_metadata: { name: 'Chef Bob', must_set_password: true },
    });
    const session = makeSession(chefUser, { access_token: 'chef-tok' });
    authStateCallback?.('SIGNED_IN', session);

    expect(service.user).toEqual(chefUser);
    expect(service.session).toEqual(session);
    expect(service.role).toBe('chef');
    expect(service.isChef).toBeTrue();
    expect(service.isOwner).toBeFalse();
    expect(service.isWaiter).toBeFalse();
    expect(service.displayName).toBe('Chef Bob');
    expect(service.mustSetPassword).toBeTrue();
    expect(service.accessToken).toBe('chef-tok');
    expect(roles[roles.length - 1]).toBe('chef');
    expect(names[names.length - 1]).toBe('Chef Bob');
    expect(pwFlags[pwFlags.length - 1]).toBeTrue();

    const waiterUser = makeUser({
      email: 'waiter@example.com',
      app_metadata: { role: 'waiter' },
      user_metadata: {},
    });
    authStateCallback?.('TOKEN_REFRESHED', makeSession(waiterUser));

    expect(service.role).toBe('waiter');
    expect(service.isWaiter).toBeTrue();
    expect(service.displayName).toBe('waiter@example.com');
    expect(service.mustSetPassword).toBeFalse();

    const ownerUser = makeUser({ app_metadata: {} });
    authStateCallback?.('USER_UPDATED', makeSession(ownerUser));

    expect(service.role).toBe('owner');
    expect(service.isOwner).toBeTrue();

    subRole.unsubscribe();
    subName.unsubscribe();
    subPw.unsubscribe();
  });

  it('clears session if getSession returns an error', async () => {
    const user = makeUser();
    authStateCallback?.('SIGNED_IN', makeSession(user));
    mockAuth.getSession.and.resolveTo({
      data: { session: null },
      error: new Error('network error'),
    });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: SupabaseService, useValue: { client: { auth: mockAuth } } },
      ],
    });
    const fresh = TestBed.inject(AuthService);
    await fresh.init();

    expect(fresh.session).toBeNull();
    expect(fresh.user).toBeNull();
    expect(fresh.ready).toBeTrue();
    fresh.ngOnDestroy();
  });

  it('fetchUser updates user on success and re-syncs session on error', async () => {
    const user = makeUser();
    mockAuth.getUser.and.resolveTo({ data: { user }, error: null });

    const fetched = await service.fetchUser();
    expect(fetched).toEqual(user);
    expect(service.user).toEqual(user);

    mockAuth.getUser.and.resolveTo({
      data: { user: null },
      error: new Error('invalid token'),
    });
    mockAuth.getSession.and.resolveTo({
      data: { session: null },
      error: null,
    });
    const afterError = await service.fetchUser();
    expect(afterError).toBeNull();
    expect(service.session).toBeNull();
  });

  it('fetchUser clears session when getUser returns null user without error', async () => {
    const user = makeUser();
    await service.init();
    authStateCallback?.('SIGNED_IN', makeSession(user));
    mockAuth.getUser.and.resolveTo({ data: { user: null }, error: null });

    const result = await service.fetchUser();
    expect(result).toBeNull();
    expect(service.session).toBeNull();
  });

  it('signIn updates state immediately on success and throws on error', async () => {
    const user = makeUser();
    const session = makeSession(user, { access_token: 'new-tok' });
    mockAuth.signInWithPassword.and.resolveTo({
      data: { user, session },
      error: null,
    });

    await service.signIn('owner@example.com', 'secret');
    expect(service.session).toEqual(session);
    expect(service.user).toEqual(user);
    expect(service.ready).toBeTrue();
    expect(service.accessToken).toBe('new-tok');

    const signInError = new Error('Invalid credentials');
    mockAuth.signInWithPassword.and.resolveTo({
      data: { user: null, session: null },
      error: signInError,
    });

    await expectAsync(
      service.signIn('bad@example.com', 'wrong')
    ).toBeRejectedWith(signInError);
  });

  it('signOut clears state immediately and throws on error', async () => {
    const user = makeUser();
    await service.init();
    authStateCallback?.('SIGNED_IN', makeSession(user));

    await service.signOut();
    expect(service.session).toBeNull();
    expect(service.user).toBeNull();
    expect(service.ready).toBeTrue();

    const signOutError = new Error('Sign out failed');
    mockAuth.signOut.and.resolveTo({ error: signOutError });
    await expectAsync(service.signOut()).toBeRejectedWith(signOutError);
  });

  it('updatePassword clears must_set_password and refreshes user', async () => {
    const initial = makeUser({
      user_metadata: { name: 'Alice', must_set_password: true },
    });
    const refreshed = makeUser({
      user_metadata: { name: 'Alice', must_set_password: false },
    });
    await service.init();
    authStateCallback?.('SIGNED_IN', makeSession(initial));

    mockAuth.updateUser.and.resolveTo({
      data: { user: refreshed },
      error: null,
    });
    mockAuth.getUser.and.resolveTo({ data: { user: refreshed }, error: null });

    await service.updatePassword('StrongPass12!');
    expect(mockAuth.updateUser).toHaveBeenCalledWith({
      password: 'StrongPass12!',
      data: { name: 'Alice', must_set_password: false },
    });
    expect(service.mustSetPassword).toBeFalse();
    expect(service.user).toEqual(refreshed);
  });

  it('updatePassword throws when updateUser fails', async () => {
    const err = new Error('Weak password');
    mockAuth.updateUser.and.resolveTo({ data: { user: null }, error: err });

    await expectAsync(service.updatePassword('123')).toBeRejectedWith(err);
  });

  it('apiFetch refreshes session if needed, sends auth headers, and parses JSON', async () => {
    const user = makeUser();
    const session = makeSession(user, { access_token: 'api-tok' });
    mockAuth.getSession.and.resolveTo({ data: { session }, error: null });

    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(
      new Response(JSON.stringify({ users: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await service.apiFetch<{ users: unknown[] }>('/users');
    expect(result).toEqual({ users: [] });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.calls.mostRecent().args;
    expect(url).toBe(`${environment.functionsUrl}/admin-users/users`);
    const headers = init?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer api-tok');
    expect(headers.get('apikey')).toBe(environment.supabasePublishableKey);
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('apiFetch throws when no token is available even after refresh', async () => {
    mockAuth.getSession.and.resolveTo({
      data: { session: null },
      error: null,
    });

    await expectAsync(service.apiFetch('/users')).toBeRejectedWithError(
      'You need to sign in again.'
    );
  });

  it('apiFetch surfaces server error messages', async () => {
    const user = makeUser();
    mockAuth.getSession.and.resolveTo({
      data: { session: makeSession(user) },
      error: null,
    });
    spyOn(window, 'fetch').and.resolveTo(
      new Response(JSON.stringify({ message: 'Owner access required.' }), {
        status: 403,
      })
    );

    await expectAsync(service.apiFetch('/users')).toBeRejectedWithError(
      'Owner access required.'
    );
  });

  it('apiFetch falls back to status message on non-JSON error response', async () => {
    const user = makeUser();
    mockAuth.getSession.and.resolveTo({
      data: { session: makeSession(user) },
      error: null,
    });
    spyOn(window, 'fetch').and.resolveTo(
      new Response('not json', { status: 502 })
    );

    await expectAsync(service.apiFetch('/users')).toBeRejectedWithError(
      'Request failed (502)'
    );
  });

  it('ngOnDestroy unsubscribes from auth state listener and allows re-init', async () => {
    await service.init();
    service.ngOnDestroy();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);

    await service.init();
    expect(mockAuth.onAuthStateChange).toHaveBeenCalledTimes(2);
  });
});
