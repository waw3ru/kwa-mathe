import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import type { MenuItem } from '../../../common';
import { StoreService } from '../../services';

@Component({
  selector: 'mathe-menu',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, RouterLink],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Menu</h1>
          <p>Manage items, availability, and the customer-facing QR menu.</p>
        </div>
        <div class="row">
          <a class="btn secondary" routerLink="/menu/print" target="_blank">Open printable menu</a>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title">{{ editingId() ? 'Edit menu item' : 'Add menu item' }}</div>
          <div class="stack">
            <div class="field"><label for="menu-name">Name</label><input id="menu-name" [(ngModel)]="form.name" placeholder="Dish name" /></div>
            <div class="field"><label for="menu-desc">Description</label><textarea id="menu-desc" [(ngModel)]="form.description" placeholder="Short description"></textarea></div>
            <div class="grid-2">
              <div class="field"><label for="menu-cat">Category</label><input id="menu-cat" [(ngModel)]="form.category" placeholder="Mains / Drinks / Snacks" /></div>
              <div class="field"><label for="menu-price">Price (KES)</label><input id="menu-price" type="number" min="0" [(ngModel)]="form.price" /></div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label for="menu-chef">Chef</label>
                <select id="menu-chef" [(ngModel)]="form.chefName">
                  <option value="">Select chef</option>
                  @for (c of store.chefs(); track c.id) { <option [value]="c.name">{{ c.name }}</option> }
                </select>
              </div>
              <div class="field">
                <label for="menu-avail">Availability</label>
                <select id="menu-avail" [(ngModel)]="form.available">
                  <option [ngValue]="true">Available (shown on menu)</option>
                  <option [ngValue]="false">Unavailable (hidden)</option>
                </select>
              </div>
            </div>
            @if (error()) { <div class="notice" style="background:#fdeceb;border-color:#f2d3ce;color:#8a2f24;">{{ error() }}</div> }
            <div class="row">
              <button class="btn" type="button" (click)="save()">{{ editingId() ? 'Save changes' : 'Add item' }}</button>
              @if (editingId()) { <button class="btn secondary" type="button" (click)="cancelEdit()">Cancel</button> }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Menu QR code</div>
          <p class="muted" style="margin-bottom:12px;">Customers scan this to open the live menu. Only available items appear.</p>
          <div class="row" style="align-items:flex-start;">
            <div style="background:#fff;border:1px solid #e3e8df;border-radius:12px;padding:10px;width:200px;height:200px;display:grid;place-items:center;">
              @if (qrDataUrl()) {
                <img [src]="qrDataUrl()" alt="Menu QR code" style="width:180px;height:180px;" />
              } @else {
                <span class="muted">Generating...</span>
              }
            </div>
            <div class="stack" style="flex:1; min-width:220px;">
              <div class="field">
                <label for="menu-url">Menu URL</label>
                <input id="menu-url" [value]="menuUrl" readonly />
              </div>
              <div class="row">
                <button class="btn secondary sm" type="button" (click)="copyUrl()">{{ copied() ? 'Copied' : 'Copy link' }}</button>
                <a class="btn secondary sm" [href]="qrDataUrl() || null" download="kwa-mathe-menu-qr.png">Download QR</a>
              </div>
              <div class="notice">The printable menu is generated on the fly from available items, so unavailable dishes are automatically hidden.</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">All menu items <span class="muted">{{ store.menu().length }}</span></div>
        @if (store.menu().length === 0) {
          <div class="empty">No menu items yet.</div>
        } @else {
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Chef</th>
                <th class="right">Price</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (m of store.menu(); track m.id) {
                <tr>
                  <td>
                    <div>{{ m.name }}</div>
                    <div class="muted">{{ m.description }}</div>
                  </td>
                  <td>{{ m.category }}</td>
                  <td>{{ m.chefName }}</td>
                  <td class="right mono">{{ m.price | currency:'KES ':'symbol':'1.0-0' }}</td>
                  <td>
                    <span class="badge" [class]="m.available ? 'completed' : 'cancelled'">{{ m.available ? 'available' : 'hidden' }}</span>
                  </td>
                  <td>
                    <div class="row">
                      <button class="btn secondary sm" type="button" (click)="toggle(m.id)">{{ m.available ? 'Hide' : 'Show' }}</button>
                      <button class="btn secondary sm" type="button" (click)="edit(m)">Edit</button>
                      <button class="btn danger sm" type="button" (click)="remove(m.id)">Delete</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
})
export class MenuComponent {
  readonly store = inject(StoreService);
  readonly qrDataUrl = signal('');
  readonly copied = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly error = signal('');
  readonly menuUrl = `${location.origin}/menu/print`;

  form: Omit<MenuItem, 'id'> = this.emptyForm();

  constructor() {
    void this.generateQr();
  }

  async generateQr() {
    try {
      const QRCode = await import('qrcode');
      const url = await QRCode.toDataURL(this.menuUrl, { width: 360, margin: 1, color: { dark: '#18321f', light: '#ffffff' } });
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
      this.copied.set(false);
    }
  }

  save() {
    this.error.set('');
    if (!this.form.name.trim()) { this.error.set('Name is required.'); return; }
    if (!this.form.category.trim()) { this.error.set('Category is required.'); return; }
    if (Number(this.form.price) <= 0) { this.error.set('Price must be greater than 0.'); return; }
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
      this.store.updateMenuItem(editing, payload);
      this.cancelEdit();
    } else {
      this.store.addMenuItem(payload);
      this.form = this.emptyForm();
    }
  }

  edit(item: MenuItem) {
    this.editingId.set(item.id);
    this.form = { name: item.name, description: item.description, category: item.category, price: item.price, available: item.available, chefName: item.chefName };
  }

  cancelEdit() {
    this.editingId.set(null);
    this.form = this.emptyForm();
  }

  toggle(id: string) { this.store.toggleAvailability(id); }
  remove(id: string) {
    if (confirm('Delete this menu item?')) this.store.removeMenuItem(id);
  }

  private emptyForm(): Omit<MenuItem, 'id'> {
    return { name: '', description: '', category: '', price: 0, available: true, chefName: '' };
  }
}
