import type { OnDestroy } from '@angular/core';
import { inject, Injectable } from '@angular/core';
import type { Session, User } from '@supabase/supabase-js';
import type { Observable } from 'rxjs';
import { BehaviorSubject, distinctUntilChanged, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { SupabaseService } from './supabase.service';

export type AppRole = 'owner' | 'waiter' | 'chef' | 'anonymous';

function resolveRole(user: User | null): AppRole {
  if (!user) return 'anonymous';
  const role = user.app_metadata?.['role'];
  if (role === 'waiter' || role === 'chef') return role;
  if (!role || role === 'owner') return 'owner';
  return 'anonymous';
}

function resolveDisplayName(user: User | null): string {
  return (user?.user_metadata?.['name'] as string) || user?.email || 'User';
}

@Injectable({ providedIn: 'root' })
export class AuthService implements OnDestroy {
  private readonly sessionSubject = new BehaviorSubject<Session | null>(null);
  private readonly userSubject = new BehaviorSubject<User | null>(null);
  private readonly readySubject = new BehaviorSubject<boolean>(false);

  readonly session$: Observable<Session | null> =
    this.sessionSubject.asObservable();
  readonly user$: Observable<User | null> = this.userSubject.asObservable();
  readonly ready$: Observable<boolean> = this.readySubject.asObservable();

  readonly role$: Observable<AppRole> = this.user$.pipe(
    map((user) => resolveRole(user)),
    distinctUntilChanged()
  );
  readonly isOwner$: Observable<boolean> = this.user$.pipe(
    map((user) => Boolean(user) && resolveRole(user) === 'owner'),
    distinctUntilChanged()
  );
  readonly isChef$: Observable<boolean> = this.user$.pipe(
    map((user) => Boolean(user) && resolveRole(user) === 'chef'),
    distinctUntilChanged()
  );
  readonly isWaiter$: Observable<boolean> = this.user$.pipe(
    map((user) => Boolean(user) && resolveRole(user) === 'waiter'),
    distinctUntilChanged()
  );
  readonly isAnonymous$: Observable<boolean> = this.user$.pipe(
    map((user) => !user || resolveRole(user) === 'anonymous'),
    distinctUntilChanged()
  );
  readonly isAuthenticated$: Observable<boolean> = this.user$.pipe(
    map((user) => Boolean(user) && resolveRole(user) !== 'anonymous'),
    distinctUntilChanged()
  );
  readonly displayName$: Observable<string> = this.user$.pipe(
    map((user) => resolveDisplayName(user)),
    distinctUntilChanged()
  );
  readonly mustSetPassword$: Observable<boolean> = this.user$.pipe(
    map((user) => Boolean(user?.user_metadata?.['must_set_password'])),
    distinctUntilChanged()
  );

  private readonly supa = inject(SupabaseService);
  private initPromise: Promise<void> | null = null;
  private authSubscription: { unsubscribe: () => void } | null = null;

  constructor() {
    void this.init();
  }

  ngOnDestroy() {
    this.authSubscription?.unsubscribe();
    this.authSubscription = null;
    this.initPromise = null;
  }

  get session(): Session | null {
    return this.sessionSubject.value;
  }

  get user(): User | null {
    return this.userSubject.value;
  }

  get ready(): boolean {
    return this.readySubject.value;
  }

  get role(): AppRole {
    return resolveRole(this.userSubject.value);
  }

  get isOwner(): boolean {
    return Boolean(this.userSubject.value) && this.role === 'owner';
  }

  get isChef(): boolean {
    return Boolean(this.userSubject.value) && this.role === 'chef';
  }

  get isWaiter(): boolean {
    return Boolean(this.userSubject.value) && this.role === 'waiter';
  }

  get isAnonymous(): boolean {
    return !this.userSubject.value || this.role === 'anonymous';
  }

  get isAuthenticated(): boolean {
    return Boolean(this.userSubject.value) && this.role !== 'anonymous';
  }

  get displayName(): string {
    return resolveDisplayName(this.userSubject.value);
  }

  get mustSetPassword(): boolean {
    return Boolean(
      this.userSubject.value?.user_metadata?.['must_set_password']
    );
  }

  get accessToken(): string | null {
    return this.sessionSubject.value?.access_token ?? null;
  }

  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initialize().catch((error) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  private async initialize(): Promise<void> {
    if (!this.authSubscription) {
      const { data: listener } = this.supa.client.auth.onAuthStateChange(
        (_event, session) => {
          this.setSession(session);
          this.readySubject.next(true);
        }
      );
      this.authSubscription = listener.subscription;
    }

    try {
      const { data, error } = await this.supa.client.auth.getSession();
      if (error) {
        this.setSession(null);
      } else {
        this.setSession(data.session ?? null);
      }
    } finally {
      this.readySubject.next(true);
    }
  }

  private setSession(session: Session | null) {
    this.sessionSubject.next(session);
    this.userSubject.next(session?.user ?? null);
  }

  async fetchUser(): Promise<User | null> {
    await this.init();
    const { data, error } = await this.supa.client.auth.getUser();
    if (error) {
      const { data: sessionData } = await this.supa.client.auth.getSession();
      this.setSession(sessionData.session ?? null);
      return this.user;
    }

    if (!data?.user) {
      this.setSession(null);
    } else {
      this.userSubject.next(data.user);
    }
    this.readySubject.next(true);
    return this.user;
  }

  async signIn(email: string, password: string) {
    const { data, error } = await this.supa.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    this.sessionSubject.next(data.session ?? null);
    this.userSubject.next(data.user ?? data.session?.user ?? null);
    this.readySubject.next(true);
  }

  async signOut() {
    const { error } = await this.supa.client.auth.signOut();
    if (error) throw error;
    this.setSession(null);
    this.readySubject.next(true);
  }

  async updatePassword(password: string) {
    const meta = {
      ...(this.user?.user_metadata ?? {}),
      must_set_password: false,
    };
    const { data: updateData, error } = await this.supa.client.auth.updateUser({
      password,
      data: meta,
    });
    if (error) throw error;
    const { data } = await this.supa.client.auth.getUser();
    this.userSubject.next(data.user ?? updateData.user ?? this.user);
  }

  async apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    await this.init();
    if (!this.accessToken) {
      const { data } = await this.supa.client.auth.getSession();
      this.setSession(data.session ?? null);
    }

    const token = this.accessToken;
    if (!token) throw new Error('You need to sign in again.');

    const headers = new Headers(init.headers || {});
    headers.set('Content-Type', 'application/json');
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('apikey', environment.supabasePublishableKey);

    const res = await fetch(`${environment.functionsUrl}/admin-users${path}`, {
      ...init,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        (data && (data.message || data.detail)) ||
        `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return data as T;
  }
}
