import { inject, Injectable, signal } from '@angular/core';

import { SupabaseService } from './supabase.service';

export interface BrandSettings {
  brandName: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
}

export const DEFAULT_BRAND: BrandSettings = {
  brandName: 'Kwa Mathe',
  logoUrl: '',
  primaryColor: '#18321f',
  accentColor: '#d4a24a',
  backgroundColor: '#f6f7f2',
};

const KEY = 'km-brand-settings';

function hexToHsl(hex: string): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '147 35% 17%';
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
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '45 30% 96%';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 140 ? '150 20% 10%' : '45 30% 96%';
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly supa = inject(SupabaseService);
  readonly settings = signal<BrandSettings>({ ...DEFAULT_BRAND });

  constructor() {
    this.loadLocal();
    void this.loadRemote();
  }

  get current(): BrandSettings {
    return this.settings();
  }

  private loadLocal() {
    try {
      const raw = localStorage.getItem(KEY);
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
    this.settings.set({ ...settings });
    const root = document.documentElement;
    root.style.setProperty('--primary', hexToHsl(settings.primaryColor));
    root.style.setProperty(
      '--primary-foreground',
      contrastForeground(settings.primaryColor)
    );
    root.style.setProperty('--accent', hexToHsl(settings.accentColor));
    root.style.setProperty(
      '--accent-foreground',
      contrastForeground(settings.accentColor)
    );
    root.style.setProperty('--background', hexToHsl(settings.backgroundColor));
    root.style.setProperty('--ring', hexToHsl(settings.primaryColor));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', settings.primaryColor);
    if (persistLocal) localStorage.setItem(KEY, JSON.stringify(settings));
    else localStorage.setItem(KEY, JSON.stringify(settings));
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
