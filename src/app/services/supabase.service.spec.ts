import { TestBed } from '@angular/core/testing';

import { SupabaseService } from './supabase.service';

describe('SupabaseService', () => {
  let service: SupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SupabaseService] });
    service = TestBed.inject(SupabaseService);
  });

  it('initializes a Supabase client with auth, from, and storage', () => {
    expect(service).toBeTruthy();
    expect(service.client).toBeDefined();
    expect(service.client.auth).toBeDefined();
    expect(typeof service.client.from).toBe('function');
    expect(service.client.storage).toBeDefined();
  });
});
