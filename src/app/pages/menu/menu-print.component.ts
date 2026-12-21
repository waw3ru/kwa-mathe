import { CurrencyPipe } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import type { MenuItem } from '../../../common';
import { DataService, ThemeService } from '../../services';

@Component({
  selector: 'mathe-menu-print',
  standalone: true,
  imports: [CurrencyPipe, RouterLink],
  template: `
    <div class="min-h-screen bg-white px-4 py-6 text-[#1f2a1f]">
      <div class="mx-auto max-w-2xl">
        <div
          class="mb-6 flex items-start justify-between gap-4 border-b-2 border-[#e9ece6] pb-5"
        >
          <div>
            <p
              class="text-[11px] font-bold uppercase tracking-[0.18em] text-[#a06a1a]"
            >
              {{ brand().brandName }}
            </p>
            <h1 class="ui-page-title mt-2 text-4xl font-bold">Our Menu</h1>
            <p class="mt-2 text-sm text-[#667a66]">
              Freshly prepared. Unavailable items are hidden automatically.
            </p>
          </div>
          <div class="flex flex-wrap gap-2 print:hidden">
            <a routerLink="/order" class="ui-btn-secondary !px-3 !py-2 text-xs">
              Place an order
            </a>
            <a routerLink="/track" class="ui-btn-secondary !px-3 !py-2 text-xs">
              Track order
            </a>
            <button class="ui-btn" type="button" (click)="print()">
              Print / Save PDF
            </button>
          </div>
        </div>

        @if (groups().length === 0) {
          <div
            class="rounded-2xl border border-dashed border-[#dbe3d6] bg-[#fafcf9] p-8 text-center text-sm text-[#7a8a7a]"
          >
            No items are available right now. Please check back shortly.
          </div>
        } @else {
          @for (group of groups(); track group.name) {
            <section class="mb-6">
              <h2
                class="mb-3 border-b border-[#edf0ea] pb-2 text-xs font-bold uppercase tracking-[0.14em] text-[hsl(var(--primary))]"
              >
                {{ group.name }}
              </h2>
              <div class="space-y-1">
                @for (item of group.items; track item.id) {
                  <div
                    class="flex items-start justify-between gap-4 border-b border-dashed border-[#edf0ea] py-3 last:border-0"
                  >
                    <div>
                      <div class="text-base font-semibold">{{ item.name }}</div>
                      @if (item.description) {
                        <div class="mt-0.5 text-sm text-[#6f7f6f]">
                          {{ item.description }}
                        </div>
                      }
                    </div>
                    <div
                      class="whitespace-nowrap pt-0.5 font-semibold text-[hsl(var(--primary))]"
                    >
                      {{ item.price | currency: 'KES ' : 'symbol' : '1.0-0' }}
                    </div>
                  </div>
                }
              </div>
            </section>
          }
        }

        <div
          class="mt-6 flex flex-wrap justify-between gap-2 border-t border-[#e9ece6] pt-4 text-xs text-[#7a8a7a]"
        >
          <span>Generated on {{ today }}</span>
          <span>{{ brand().brandName }}</span>
        </div>
      </div>
    </div>
  `,
})
export class MenuPrintComponent implements OnDestroy {
  readonly data = inject(DataService);
  readonly theme = inject(ThemeService);
  readonly availableMenu = toSignal(this.data.availableMenu$, {
    initialValue: this.data.availableMenu,
  });
  readonly brand = toSignal(this.theme.settings$, {
    initialValue: this.theme.current,
  });
  readonly today = new Date().toLocaleDateString();

  constructor() {
    void this.data.refreshAll();
  }

  ngOnDestroy() {
    this.data.ngOnDestroy();
  }

  readonly groups = computed(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of this.availableMenu()) {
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
