import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { BehaviorSubject } from 'rxjs';

import { SupabaseService } from './supabase.service';

export interface BrandSettings {
  brandName: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
}

export type ThemeMode = 'light' | 'dark';

export const DEFAULT_BRAND: BrandSettings = {
  brandName: 'Kwa Mathe',
  logoUrl: '',
  primaryColor: '#18321f',
  accentColor: '#d4a24a',
  backgroundColor: '#f6f7f2',
};

const BRAND_KEY = 'km-brand-settings';
const MODE_KEY = 'km-theme-mode';

function normalizeHex(hex: string): string | null {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  return /^[0-9a-fA-F]{6}$/.test(full) ? full : null;
}

function hexToHsl(hex: string): string {
  const full = normalizeHex(hex);
  if (!full) return '147 35% 17%';
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function contrastForeground(hex: string): string {
  const full = normalizeHex(hex);
  if (!full) return '45 30% 96%';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 140 ? '150 20% 10%' : '45 30% 96%';
}

/**
 * Only allow image URLs that are http(s), relative, blob or data:image.
 * This prevents `javascript:` and other unsafe URL schemes reaching [src].
 */
export function isSafeImageUrl(value: string): boolean {
  const url = value.trim();
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('blob:')) return true;
  if (url.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly supa = inject(SupabaseService);
  private readonly document = inject(DOCUMENT);
  private readonly settingsSubject = new BehaviorSubject<BrandSettings>({
    ...DEFAULT_BRAND,
  });
  private readonly modeSubject = new BehaviorSubject<ThemeMode>('light');

  readonly settings$: Observable<BrandSettings> =
    this.settingsSubject.asObservable();
  readonly mode$: Observable<ThemeMode> = this.modeSubject.asObservable();

  constructor() {
    this.loadLocal();
    void this.loadRemote();
  }

  get settings(): BrandSettings {
    return this.settingsSubject.value;
  }

  get current(): BrandSettings {
    return this.settingsSubject.value;
  }

  get mode(): ThemeMode {
    return this.modeSubject.value;
  }

  get isDark(): boolean {
    return this.modeSubject.value === 'dark';
  }

  toggleMode() {
    this.setMode(this.modeSubject.value === 'dark' ? 'light' : 'dark');
  }

  setMode(mode: ThemeMode) {
    this.modeSubject.next(mode);
    this.document.documentElement.classList.toggle('dark', mode === 'dark');
    localStorage.setItem(MODE_KEY, mode);
  }

  private loadLocal() {
    try {
      const storedMode = localStorage.getItem(MODE_KEY) as ThemeMode | null;
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      this.setMode(storedMode ?? (prefersDark ? 'dark' : 'light'));
    } catch {
      this.setMode('light');
    }

    try {
      const raw = localStorage.getItem(BRAND_KEY);
      if (raw) this.apply({ ...DEFAULT_BRAND, ...JSON.parse(raw) }, false);
      else this.apply({ ...DEFAULT_BRAND }, false);
    } catch {
      this.apply({ ...DEFAULT_BRAND }, false);
    }
  }

  async loadRemote() {
    try {
      const { data } = await this.supa.client
        .from('settings')
        .select('*')
        .eq('id', 'default')
        .maybeSingle();
      if (data) {
        this.apply(
          {
            brandName: data['brand_name'] || DEFAULT_BRAND.brandName,
            logoUrl: data['logo_url'] || '',
            primaryColor: data['primary_color'] || DEFAULT_BRAND.primaryColor,
            accentColor: data['accent_color'] || DEFAULT_BRAND.accentColor,
            backgroundColor:
              data['background_color'] || DEFAULT_BRAND.backgroundColor,
          },
          false
        );
      }
    } catch {
      // offline/cached is fine
    }
  }

  apply(settings: BrandSettings, persistLocal = true) {
    const safeSettings: BrandSettings = {
      ...settings,
      logoUrl: isSafeImageUrl(settings.logoUrl) ? settings.logoUrl : '',
    };
    this.settingsSubject.next(safeSettings);
    const root = this.document.documentElement;
    const primaryHsl = hexToHsl(safeSettings.primaryColor);
    root.style.setProperty('--primary', primaryHsl);
    root.style.setProperty(
      '--primary-foreground',
      contrastForeground(safeSettings.primaryColor)
    );
    root.style.setProperty('--ring', primaryHsl);
    root.style.setProperty('--accent', hexToHsl(safeSettings.accentColor));
    root.style.setProperty(
      '--accent-foreground',
      contrastForeground(safeSettings.accentColor)
    );
    root.style.setProperty(
      '--background',
      hexToHsl(safeSettings.backgroundColor)
    );
    root.style.setProperty('--sidebar', primaryHsl);
    root.style.setProperty(
      '--sidebar-foreground',
      contrastForeground(safeSettings.primaryColor)
    );
    root.style.setProperty('--sidebar-accent', '0 0% 100% / 0.12');
    root.style.setProperty('--sidebar-border', '0 0% 100% / 0.16');
    const meta = this.document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', safeSettings.primaryColor);
    if (persistLocal)
      localStorage.setItem(BRAND_KEY, JSON.stringify(safeSettings));
  }

  async save(settings: BrandSettings) {
    this.apply(settings);
    try {
      await this.supa.client.from('settings').upsert({
        id: 'default',
        brand_name: settings.brandName,
        logo_url: settings.logoUrl,
        primary_color: settings.primaryColor,
        accent_color: settings.accentColor,
        background_color: settings.backgroundColor,
        updated_at: new Date().toISOString(),
      });
    } catch {
      // local already saved
    }
  }

  async reset() {
    await this.save({ ...DEFAULT_BRAND });
  }
}
