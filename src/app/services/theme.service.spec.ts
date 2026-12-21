import { TestBed } from '@angular/core/testing';

import { SupabaseService } from './supabase.service';
import { DEFAULT_BRAND, isSafeImageUrl, ThemeService } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;
  let maybeSingleSpy: jasmine.Spy;
  let upsertSpy: jasmine.Spy;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    maybeSingleSpy = jasmine
      .createSpy('maybeSingle')
      .and.resolveTo({ data: null, error: null });
    upsertSpy = jasmine.createSpy('upsert').and.resolveTo({ error: null });

    TestBed.configureTestingModule({
      providers: [
        ThemeService,
        {
          provide: SupabaseService,
          useValue: {
            client: {
              from: () => ({
                select: () => ({ eq: () => ({ maybeSingle: maybeSingleSpy }) }),
                upsert: upsertSpy,
              }),
            },
          },
        },
      ],
    });
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  describe('isSafeImageUrl', () => {
    it('accepts https, http, relative, blob, and data:image URLs', () => {
      expect(isSafeImageUrl('https://example.com/logo.png')).toBeTrue();
      expect(isSafeImageUrl('http://example.com/logo.png')).toBeTrue();
      expect(isSafeImageUrl('/assets/logo.png')).toBeTrue();
      expect(isSafeImageUrl('blob:https://example.com/123')).toBeTrue();
      expect(isSafeImageUrl('data:image/png;base64,abc')).toBeTrue();
    });

    it('rejects empty and unsafe URL schemes', () => {
      expect(isSafeImageUrl('')).toBeFalse();
      expect(isSafeImageUrl('javascript:alert(1)')).toBeFalse();
      expect(isSafeImageUrl('data:text/html,<script>')).toBeFalse();
      expect(isSafeImageUrl('not a url')).toBeFalse();
    });
  });

  it('toggles theme mode, updates dark class, and persists to localStorage', () => {
    const modes: string[] = [];
    const sub = service.mode$.subscribe((m) => modes.push(m));

    service.setMode('light');
    expect(service.mode).toBe('light');
    expect(service.isDark).toBeFalse();
    expect(document.documentElement.classList.contains('dark')).toBeFalse();

    service.toggleMode();
    expect(service.mode).toBe('dark');
    expect(service.isDark).toBeTrue();
    expect(document.documentElement.classList.contains('dark')).toBeTrue();
    expect(localStorage.getItem('km-theme-mode')).toBe('dark');

    service.toggleMode();
    expect(service.mode).toBe('light');
    expect(modes.slice(-3)).toEqual(['light', 'dark', 'light']);
    sub.unsubscribe();
  });

  it('applies brand CSS variables and sanitizes unsafe logoUrl', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);

    service.apply({
      brandName: 'Test Kitchen',
      logoUrl: 'javascript:alert(1)',
      primaryColor: '#112233',
      accentColor: '#abc',
      backgroundColor: '#ffffff',
    });

    expect(service.current.logoUrl).toBe('');
    expect(service.settings.brandName).toBe('Test Kitchen');
    expect(
      document.documentElement.style.getPropertyValue('--primary')
    ).toBeTruthy();
    expect(meta.getAttribute('content')).toBe('#112233');
    expect(
      JSON.parse(localStorage.getItem('km-brand-settings') || '{}').brandName
    ).toBe('Test Kitchen');

    meta.remove();
  });

  it('loads remote brand settings from Supabase', async () => {
    maybeSingleSpy.and.resolveTo({
      data: {
        brand_name: 'Remote Brand',
        logo_url: 'https://example.com/r.png',
        primary_color: '#224422',
        accent_color: '#ffcc00',
        background_color: '#fafafa',
      },
    });

    await service.loadRemote();
    expect(service.current.brandName).toBe('Remote Brand');
    expect(service.current.logoUrl).toBe('https://example.com/r.png');
  });

  it('saves and resets brand settings', async () => {
    await service.save({
      ...DEFAULT_BRAND,
      brandName: 'Custom Brand',
    });
    expect(service.current.brandName).toBe('Custom Brand');
    expect(upsertSpy).toHaveBeenCalledWith(
      jasmine.objectContaining({
        id: 'default',
        brand_name: 'Custom Brand',
      })
    );

    await service.reset();
    expect(service.current).toEqual(DEFAULT_BRAND);
  });
});
