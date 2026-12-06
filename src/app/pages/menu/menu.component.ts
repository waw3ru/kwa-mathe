import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import type { MenuItem } from '../../../common';
import {
  AuthService,
  DataService,
  NotifyService,
  ThemeService,
} from '../../services';

@Component({
  selector: 'mathe-menu',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, RouterLink],
  template: `
    <div class="space-y-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p
            class="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]"
          >
            Menu
          </p>
          <h1
            class="mt-1 text-2xl font-bold"
            style="font-family:var(--font-display)"
          >
            Menu & QR
          </h1>
          <p class="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Only available items appear on the customer menu.
          </p>
        </div>
        <a
          class="ui-btn-secondary !px-3 !py-2 text-xs"
          routerLink="/menu/print"
          target="_blank"
          >Open menu</a
        >
      </div>

      <div class="ui-card p-4 space-y-4">
        <div class="text-sm font-semibold">Customer QR menu</div>
        <div class="flex gap-4 items-start">
          <div
            class="grid h-36 w-36 shrink-0 place-items-center rounded-2xl border bg-white p-2"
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
          </div>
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
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="ui-label" for="menu-cat">Category</label>
              <input
                id="menu-cat"
                class="ui-input"
                [(ngModel)]="form.category"
                placeholder="Mains / Drinks"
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
              <input
                id="menu-chef"
                class="ui-input"
                [(ngModel)]="form.chefName"
                placeholder="Chef name"
              />
            </div>
            <div>
              <label class="ui-label" for="menu-avail">Availability</label>
              <select
                id="menu-avail"
                class="ui-input"
                [(ngModel)]="form.available"
              >
                <option [ngValue]="true">Available</option>
                <option [ngValue]="false">Hidden</option>
              </select>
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
          <h2 class="text-sm font-semibold">All items</h2>
          <span class="ui-badge">{{ data.menu().length }}</span>
        </div>
        @if (data.menu().length === 0) {
          <div
            class="ui-card p-6 text-center text-sm text-[hsl(var(--muted-foreground))]"
          >
            No menu items yet.
          </div>
        } @else {
          @for (m of data.menu(); track m.id) {
            <div class="ui-card p-4">
              <div class="flex items-start justify-between gap-3">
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
        }
      </div>
    </div>
  `,
})
export class MenuComponent {
  readonly data = inject(DataService);
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly notify = inject(NotifyService);

  readonly qrDataUrl = signal('');
  readonly copied = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly error = signal('');
  readonly menuUrl = `${location.origin}/menu/print`;
  readonly canManage = computed(() => this.auth.isOwner());

  form: Omit<MenuItem, 'id'> = this.emptyForm();

  constructor() {
    void this.generateQr();
  }

  async generateQr() {
    try {
      const QRCode = await import('qrcode');
      const url = await QRCode.toDataURL(this.menuUrl, {
        width: 360,
        margin: 1,
        color: { dark: this.theme.current.primaryColor, light: '#ffffff' },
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
    };
  }
  cancelEdit() {
    this.editingId.set(null);
    this.form = this.emptyForm();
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
    };
  }
}
