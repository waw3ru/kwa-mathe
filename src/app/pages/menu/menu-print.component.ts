import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import type { MenuItem } from '../../../common';
import { StoreService } from '../../services';

@Component({
  selector: 'mathe-menu-print',
  standalone: true,
  imports: [CurrencyPipe],
  template: `
    <div class="menu-page">
      <div class="menu-head">
        <div>
          <div class="eyebrow">Kwa Mathe</div>
          <h1>Our Menu</h1>
          <p>Freshly prepared. Scan the QR or view this page for today's available dishes.</p>
        </div>
        <button class="btn" type="button" (click)="print()">Print / Save PDF</button>
      </div>

      @if (groups().length === 0) {
        <div class="empty">No items are available right now. Please check back shortly.</div>
      } @else {
        @for (group of groups(); track group.name) {
          <section class="menu-section">
            <h2>{{ group.name }}</h2>
            <div class="items">
              @for (item of group.items; track item.id) {
                <div class="menu-item">
                  <div class="menu-item-main">
                    <div class="menu-item-name">{{ item.name }}</div>
                    <div class="menu-item-desc">{{ item.description }}</div>
                  </div>
                  <div class="menu-item-price">{{ item.price | currency:'KES ':'symbol':'1.0-0' }}</div>
                </div>
              }
            </div>
          </section>
        }
      }

      <footer class="menu-foot">
        <span>Generated on {{ today }}</span>
        <span>Unavailable items are hidden automatically.</span>
      </footer>
    </div>
  `,
  styles: [
    `
      .menu-page { max-width: 860px; margin: 0 auto; background: #fff; border: 1px solid #e3e8df; border-radius: 18px; padding: 32px; }
      .menu-head { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; border-bottom: 2px solid #e9ece6; padding-bottom: 20px; margin-bottom: 24px; flex-wrap: wrap; }
      .eyebrow { color: #a06a1a; font-weight: 700; font-size: 12px; text-transform: uppercase; letter-spacing: 0.14em; margin-bottom: 6px; }
      h1 { font-size: 40px; color: #18321f; margin: 0; line-height: 1; }
      .menu-head p { color: #667a66; margin-top: 10px; max-width: 520px; }
      .menu-section { margin-bottom: 26px; }
      .menu-section h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.12em; color: #18321f; margin: 0 0 12px 0; padding-bottom: 8px; border-bottom: 1px solid #edf0ea; }
      .items { display: flex; flex-direction: column; }
      .menu-item { display: flex; justify-content: space-between; gap: 24px; padding: 12px 0; border-bottom: 1px dashed #edf0ea; }
      .menu-item:last-child { border-bottom: 0; }
      .menu-item-name { font-weight: 700; color: #1f2a1f; font-size: 16px; }
      .menu-item-desc { color: #6f7f6f; font-size: 13px; margin-top: 3px; }
      .menu-item-price { font-weight: 700; color: #18321f; white-space: nowrap; font-variant-numeric: tabular-nums; padding-top: 2px; }
      .menu-foot { margin-top: 24px; padding-top: 16px; border-top: 1px solid #e9ece6; display: flex; justify-content: space-between; gap: 10px; color: #7a8a7a; font-size: 12px; flex-wrap: wrap; }
      @media print {
        :host { display: block; }
        .menu-page { border: 0; padding: 0; max-width: none; }
        .btn { display: none !important; }
      }
    `,
  ],
})
export class MenuPrintComponent {
  readonly store = inject(StoreService);
  readonly today = new Date().toLocaleDateString();

  readonly groups = computed(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of this.store.availableMenu()) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  });

  print() {
    window.print();
  }
}
