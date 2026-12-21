import { CurrencyPipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import type { MenuItem } from '../../../common';
import {
  AuthService,
  DataService,
  NotifyService,
  StorageService,
  ThemeService,
} from '../../services';
import { PaginationComponent } from '../../ui/pagination.component';
import type { SelectOption } from '../../ui/search-select.component';
import { SearchSelectComponent } from '../../ui/search-select.component';

@Component({
  selector: 'mathe-menu',
  standalone: true,
  imports: [
    FormsModule,
    CurrencyPipe,
    RouterLink,
    PaginationComponent,
    SearchSelectComponent,
  ],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p
            class="ui-page-subtitle text-xs font-semibold uppercase tracking-[0.16em]"
          >
            Menu
          </p>
          <h1 class="ui-page-title mt-1 text-2xl font-bold">Menu &amp; QR</h1>
          <p class="ui-page-subtitle mt-1 text-sm">
            Only available items appear on the customer menu.
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <a
            class="ui-btn-secondary !px-3 !py-2 text-xs"
            routerLink="/order"
            target="_blank"
            >Public ordering page</a
          >
          <a
            class="ui-btn-secondary !px-3 !py-2 text-xs"
            routerLink="/menu/print"
            target="_blank"
            >Open menu</a
          >
        </div>
      </div>

      <div class="ui-card p-4 space-y-4">
        <div class="text-sm font-semibold">Customer QR menu</div>
        <div class="flex gap-4 items-start">
          <button
            type="button"
            class="grid h-36 w-36 shrink-0 place-items-center rounded-2xl border bg-white p-2 transition-transform hover:scale-[1.02]"
            (click)="showQr.set(true)"
            aria-label="Enlarge QR code"
          >
            @if (qrDataUrl()) {
              <img
                [src]="qrDataUrl()"
                alt="Menu QR code"
                class="h-full w-full"
              />
            } @else {
              <span class="text-xs text-[hsl(var(--muted-foreground))]"
                >Generating…</span
              >
            }
          </button>
          <div class="min-w-0 flex-1 space-y-3">
            <div>
              <label class="ui-label" for="menu-url">Menu URL</label>
              <input
                id="menu-url"
                class="ui-input"
                [value]="menuUrl"
                readonly
              />
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                class="ui-btn-secondary !px-3 !py-2 text-xs"
                type="button"
                (click)="showQr.set(true)"
              >
                Enlarge QR
              </button>
              <button
                class="ui-btn-secondary !px-3 !py-2 text-xs"
                type="button"
                (click)="copyUrl()"
              >
                {{ copied() ? 'Copied' : 'Copy link' }}
              </button>
              <a
                class="ui-btn-secondary !px-3 !py-2 text-xs"
                [href]="qrDataUrl() || null"
                download="kwa-mathe-menu-qr.png"
                >Download QR</a
              >
            </div>
          </div>
        </div>
        <p class="text-xs text-[hsl(var(--muted-foreground))]">
          The printable menu is generated on the fly; unavailable items are
          hidden.
        </p>
      </div>

      @if (canManage()) {
        <div class="ui-card p-4 space-y-4">
          <div class="text-sm font-semibold">
            {{ editingId() ? 'Edit item' : 'Add menu item' }}
          </div>
          <div>
            <label class="ui-label" for="menu-name">Name</label>
            <input
              id="menu-name"
              class="ui-input"
              [(ngModel)]="form.name"
              placeholder="Dish name"
            />
          </div>
          <div>
            <label class="ui-label" for="menu-desc">Description</label>
            <textarea
              id="menu-desc"
              class="ui-input min-h-[72px]"
              [(ngModel)]="form.description"
              placeholder="Short description"
            ></textarea>
          </div>
          <div>
            <label class="ui-label" for="menu-image">Food image</label>
            <div class="flex items-center gap-3">
              <div
                class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-[hsl(var(--muted))]"
              >
                @if (form.imageUrl) {
                  <img
                    [src]="form.imageUrl"
                    alt="Food preview"
                    class="h-full w-full object-cover"
                  />
                } @else {
                  <span class="text-[10px] text-[hsl(var(--muted-foreground))]"
                    >No image</span
                  >
                }
              </div>
              <div class="flex-1">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  id="menu-image"
                  class="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[hsl(var(--primary))] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[hsl(var(--primary-foreground))]"
                  (change)="uploadImage($event)"
                />
                <p class="mt-1 text-[11px] text-[hsl(var(--muted-foreground))]">
                  Optional. PNG, JPG, WEBP or GIF up to 5 MB.
                </p>
              </div>
            </div>
            @if (uploadingImage()) {
              <p class="mt-2 text-xs text-[hsl(var(--muted-foreground))]">
                Uploading image…
              </p>
            }
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="ui-label" for="menu-cat">Category</label>
              <mathe-search-select
                inputId="menu-cat"
                [options]="categoryOptions()"
                [ngModel]="form.category"
                (ngModelChange)="form.category = $event"
                [allowCustom]="true"
                customLabel="Add category"
                placeholder="Select or add category"
                searchPlaceholder="Search or type a category…"
              />
            </div>
            <div>
              <label class="ui-label" for="menu-price">Price (KES)</label>
              <input
                id="menu-price"
                class="ui-input"
                type="number"
                min="0"
                [(ngModel)]="form.price"
              />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="ui-label" for="menu-chef">Chef / station</label>
              <mathe-search-select
                inputId="menu-chef"
                [options]="chefOptions()"
                [ngModel]="form.chefName"
                (ngModelChange)="form.chefName = $event"
                [allowCustom]="true"
                customLabel="Use chef / station"
                placeholder="Select or add chef / station"
                searchPlaceholder="Search chefs or stations…"
              />
            </div>
            <div>
              <label class="ui-label" for="menu-avail">Availability</label>
              <mathe-search-select
                inputId="menu-avail"
                [options]="availabilityOptions"
                [ngModel]="form.available ? 'true' : 'false'"
                (ngModelChange)="form.available = $event === 'true'"
                placeholder="Availability"
              />
            </div>
          </div>
          @if (error()) {
            <div
              class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {{ error() }}
            </div>
          }
          <div class="flex gap-2">
            <button class="ui-btn flex-1" type="button" (click)="save()">
              {{ editingId() ? 'Save changes' : 'Add item' }}
            </button>
            @if (editingId()) {
              <button
                class="ui-btn-secondary"
                type="button"
                (click)="cancelEdit()"
              >
                Cancel
              </button>
            }
          </div>
        </div>
      }

      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="ui-section-title text-sm font-semibold">All items</h2>
          <span class="ui-badge">{{ menu().length }}</span>
        </div>
        @if (menu().length === 0) {
          <div
            class="ui-card p-6 text-center text-sm text-[hsl(var(--muted-foreground))]"
          >
            No menu items yet.
          </div>
        } @else {
          @for (m of pagedMenu(); track m.id) {
            <div class="ui-card p-4">
              <div class="flex items-start justify-between gap-3">
                <div class="flex min-w-0 items-start gap-3">
                  @if (m.imageUrl) {
                    <img
                      [src]="m.imageUrl"
                      [alt]="m.name"
                      class="h-14 w-14 shrink-0 rounded-xl object-cover"
                    />
                  }
                  <div class="min-w-0">
                    <div class="font-semibold">{{ m.name }}</div>
                    <div
                      class="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]"
                    >
                      {{ m.category }} · {{ m.chefName || 'Unassigned' }}
                    </div>
                    @if (m.description) {
                      <div
                        class="mt-2 text-sm text-[hsl(var(--muted-foreground))]"
                      >
                        {{ m.description }}
                      </div>
                    }
                  </div>
                </div>
                <div class="text-right">
                  <div class="font-semibold">
                    {{ m.price | currency: 'KES ' : 'symbol' : '1.0-0' }}
                  </div>
                  <span
                    class="ui-badge mt-2"
                    [class]="m.available ? 'completed' : 'cancelled'"
                    >{{ m.available ? 'available' : 'hidden' }}</span
                  >
                </div>
              </div>
              @if (canManage()) {
                <div class="mt-3 flex flex-wrap gap-2">
                  <button
                    class="ui-btn-secondary !px-3 !py-2 text-xs"
                    type="button"
                    (click)="toggle(m.id)"
                  >
                    {{ m.available ? 'Hide' : 'Show' }}
                  </button>
                  <button
                    class="ui-btn-secondary !px-3 !py-2 text-xs"
                    type="button"
                    (click)="edit(m)"
                  >
                    Edit
                  </button>
                  <button
                    class="ui-btn-danger !px-3 !py-2 text-xs"
                    type="button"
                    (click)="remove(m.id)"
                  >
                    Delete
                  </button>
                </div>
              }
            </div>
          }
          <mathe-pagination
            [page]="page()"
            [total]="menu().length"
            [pageSize]="pageSize"
            (pageChange)="page.set($event)"
          />
        }
      </div>

      @if (showQr()) {
        <div
          class="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          (click)="showQr.set(false)"
          (keyup.enter)="showQr.set(false)"
          role="dialog"
          aria-modal="true"
          aria-label="Menu QR code"
        >
          <div
            class="w-full max-w-sm rounded-3xl bg-white p-5 text-center text-[#1f2a1f]"
            (click)="$event.stopPropagation()"
            (keyup.enter)="showQr.set(false)"
            tabindex="0"
          >
            <div class="flex items-center justify-between">
              <h2 class="text-base font-bold">Scan to view menu</h2>
              <button
                type="button"
                tabindex="0"
                class="rounded-lg p-1.5 hover:bg-black/5"
                (click)="showQr.set(false)"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div class="mt-4 rounded-2xl border bg-white p-3">
              @if (qrDataUrl()) {
                <img
                  [src]="qrDataUrl()"
                  alt="Menu QR code"
                  class="mx-auto h-auto w-full max-w-[18rem]"
                />
              }
            </div>
            <p class="mt-3 text-xs text-[#5c6b5c]">
              {{ brand().brandName }} · {{ menuUrl }}
            </p>
            <a
              class="ui-btn mt-4 w-full"
              [href]="qrDataUrl() || null"
              download="kwa-mathe-menu-qr.png"
              >Download QR</a
            >
          </div>
        </div>
      }
    </div>
  `,
})
export class MenuComponent implements OnDestroy {
  readonly data = inject(DataService);
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly notify = inject(NotifyService);
  private readonly storage = inject(StorageService);

  readonly menu = toSignal(this.data.menu$, { initialValue: this.data.menu });
  readonly brand = toSignal(this.theme.settings$, {
    initialValue: this.theme.current,
  });
  readonly canManage = toSignal(this.auth.isOwner$, {
    initialValue: this.auth.isOwner,
  });
  readonly qrDataUrl = signal('');
  readonly copied = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly error = signal('');
  readonly showQr = signal(false);
  readonly uploadingImage = signal(false);
  readonly page = signal(1);
  readonly pageSize = 8;
  readonly availabilityOptions = [
    { value: 'true', label: 'Available' },
    { value: 'false', label: 'Hidden' },
  ];
  private readonly defaultCategories = [
    'Breakfast',
    'Desserts',
    'Drinks',
    'Grill',
    'Mains',
    'Sides',
    'Snacks',
    'Starters',
  ];
  private readonly defaultStations = [
    'Main Kitchen',
    'Grill',
    'Bar',
    'Unassigned',
  ];
  private readonly fetchedChefs = signal<SelectOption[]>([]);
  private readonly editingValueTick = signal(0);

  readonly categoryOptions = computed<SelectOption[]>(() => {
    this.editingValueTick();
    const values = new Set<string>(this.defaultCategories);
    for (const item of this.menu()) {
      if (item.category?.trim()) values.add(item.category.trim());
    }
    if (this.form.category?.trim()) values.add(this.form.category.trim());
    return Array.from(values)
      .sort((a, b) => a.localeCompare(b))
      .map((value) => ({ value, label: value }));
  });

  readonly chefOptions = computed<SelectOption[]>(() => {
    this.editingValueTick();
    const map = new Map<string, SelectOption>();
    for (const chef of this.fetchedChefs()) {
      map.set(chef.value, chef);
    }
    for (const item of this.menu()) {
      const name = item.chefName?.trim();
      if (name && !map.has(name)) {
        map.set(name, { value: name, label: name });
      }
    }
    for (const station of this.defaultStations) {
      if (!map.has(station)) {
        map.set(station, { value: station, label: station });
      }
    }
    const current = this.form.chefName?.trim();
    if (current && !map.has(current)) {
      map.set(current, { value: current, label: current });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label)
    );
  });

  readonly pagedMenu = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.menu().slice(start, start + this.pageSize);
  });
  readonly menuUrl = `${location.origin}/menu/print`;

  form: Omit<MenuItem, 'id'> = this.emptyForm();

  constructor() {
    void this.generateQr();
    if (this.auth.isOwner && typeof this.auth.apiFetch === 'function') {
      void this.loadChefs();
    }
  }

  private async loadChefs() {
    try {
      const res = await this.auth.apiFetch<{
        users?: {
          name?: string;
          email?: string;
          role?: string | null;
          status?: string;
          on_leave?: boolean;
        }[];
      }>('/users');
      const users = Array.isArray(res?.users) ? res.users : [];
      const chefs = users
        .filter(
          (user) =>
            user.role === 'chef' &&
            (user.status ?? 'hired') === 'hired' &&
            !user.on_leave
        )
        .map((user) => {
          const label = (user.name || user.email || '').trim();
          return {
            value: label,
            label,
            ...(user.name && user.email ? { hint: user.email } : {}),
          };
        })
        .filter((opt) => Boolean(opt.value));
      this.fetchedChefs.set(chefs);
    } catch {
      // Keep menu usable with default stations and existing chef names
    }
  }

  ngOnDestroy() {
    this.auth.ngOnDestroy();
    this.data.ngOnDestroy();
  }

  async generateQr() {
    try {
      const QRCode = await import('qrcode');
      const url = await QRCode.toDataURL(this.menuUrl, {
        width: 360,
        margin: 1,
        color: { dark: this.brand().primaryColor, light: '#ffffff' },
      });
      this.qrDataUrl.set(url);
    } catch {
      this.qrDataUrl.set('');
    }
  }

  async copyUrl() {
    try {
      await navigator.clipboard.writeText(this.menuUrl);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      /* ignore */
    }
  }

  async save() {
    this.error.set('');
    if (!this.form.name.trim()) {
      this.error.set('Name is required.');
      return;
    }
    if (!this.form.category.trim()) {
      this.error.set('Category is required.');
      return;
    }
    if (Number(this.form.price) <= 0) {
      this.error.set('Price must be greater than 0.');
      return;
    }
    const payload = {
      name: this.form.name.trim(),
      description: this.form.description.trim(),
      category: this.form.category.trim(),
      price: Number(this.form.price),
      available: Boolean(this.form.available),
      chefName: this.form.chefName || 'Unassigned',
      imageUrl: this.form.imageUrl || '',
    };
    const editing = this.editingId();
    if (editing) {
      await this.data.updateMenuItem(editing, payload);
      this.notify.success('Menu item updated.');
      this.cancelEdit();
    } else {
      await this.data.addMenuItem(payload);
      this.notify.success('Menu item added.');
      this.form = this.emptyForm();
    }
  }

  edit(item: MenuItem) {
    this.editingId.set(item.id);
    this.form = {
      name: item.name,
      description: item.description,
      category: item.category,
      price: item.price,
      available: item.available,
      chefName: item.chefName,
      imageUrl: item.imageUrl || '',
    };
    this.editingValueTick.update((n) => n + 1);
  }
  cancelEdit() {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.editingValueTick.update((n) => n + 1);
  }
  async uploadImage(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingImage.set(true);
    try {
      this.form.imageUrl = await this.storage.upload(
        'menu-images',
        file,
        this.form.category || 'food'
      );
      this.notify.success('Image uploaded.');
    } catch (e: unknown) {
      this.notify.error(
        e instanceof Error ? e.message : 'Image upload failed.'
      );
    } finally {
      this.uploadingImage.set(false);
      input.value = '';
    }
  }

  async toggle(id: string) {
    await this.data.toggleAvailability(id);
  }
  async remove(id: string) {
    if (confirm('Delete this menu item?')) {
      await this.data.removeMenuItem(id);
      this.notify.info('Menu item removed.');
    }
  }
  private emptyForm(): Omit<MenuItem, 'id'> {
    return {
      name: '',
      description: '',
      category: '',
      price: 0,
      available: true,
      chefName: '',
      imageUrl: '',
    };
  }
}
