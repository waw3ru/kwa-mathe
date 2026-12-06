import { computed, inject, Injectable, signal } from '@angular/core';
import type { Session, User } from '@supabase/supabase-js';

import { environment } from '../../environments/environment';
import { SupabaseService } from './supabase.service';

export type AppRole = 'owner' | 'waiter' | 'chef';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly session = signal<Session | null>(null);
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);

  readonly role = computed<AppRole>(() => {
    const role = this.user()?.app_metadata?.['role'];
    if (role === 'waiter' || role === 'chef') return role;
    return 'owner';
  });
  readonly isOwner = computed(() => this.role() === 'owner');
  readonly isChef = computed(() => this.role() === 'chef');
  readonly isWaiter = computed(() => this.role() === 'waiter');
  readonly displayName = computed(() => {
    const u = this.user();
    return (u?.user_metadata?.['name'] as string) || u?.email || 'User';
  });
  readonly mustSetPassword = computed(() => {
    const u = this.user();
    return Boolean(u?.user_metadata?.['must_set_password']);
  });

  private readonly supa = inject(SupabaseService);

  constructor() {
    void this.init();
  }

  async init() {
    const { data } = await this.supa.client.auth.getSession();
    this.session.set(data.session ?? null);
    this.user.set(data.session?.user ?? null);
    this.ready.set(true);
    this.supa.client.auth.onAuthStateChange((_event, session) => {
      this.session.set(session);
      this.user.set(session?.user ?? null);
      this.ready.set(true);
    });
  }

  async fetchUser() {
    const { data } = await this.supa.client.auth.getUser();
    this.user.set(data?.user ?? null);
    this.ready.set(true);
  }

  async signIn(email: string, password: string) {
    const { error } = await this.supa.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  }

  async signOut() {
    await this.supa.client.auth.signOut();
  }

  async updatePassword(password: string) {
    const meta = {
      ...(this.user()?.user_metadata ?? {}),
      must_set_password: false,
    };
    const { error } = await this.supa.client.auth.updateUser({
      password,
      data: meta,
    });
    if (error) throw error;
    // refresh local user
    const { data } = await this.supa.client.auth.getUser();
    this.user.set(data.user ?? this.user());
  }

  get accessToken(): string | null {
    return this.session()?.access_token ?? null;
  }

  async apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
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
