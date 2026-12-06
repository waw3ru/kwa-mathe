import { Component, computed, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';

@Component({
  selector: 'mathe-pagination',
  standalone: true,
  imports: [LucideChevronLeft, LucideChevronRight],
  template: `
    @if (pageCount() > 1) {
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-t px-1 pt-3 text-xs text-[hsl(var(--muted-foreground))]"
      >
        <span> Showing {{ from() }}–{{ to() }} of {{ total() }} </span>
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="ui-btn-ghost !px-2 !py-1.5"
            [disabled]="page() <= 1"
            aria-label="Previous page"
            (click)="go(page() - 1)"
          >
            <svg lucideChevronLeft class="h-4 w-4"></svg>
          </button>
          @for (item of pages(); track $index) {
            @if (item === 0) {
              <span class="px-1">…</span>
            } @else {
              <button
                type="button"
                class="min-w-8 rounded-lg px-2 py-1.5 font-semibold transition-colors"
                [class]="
                  item === page()
                    ? 'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                    : 'hover:bg-[hsl(var(--muted))]'
                "
                (click)="go(item)"
              >
                {{ item }}
              </button>
            }
          }
          <button
            type="button"
            class="ui-btn-ghost !px-2 !py-1.5"
            [disabled]="page() >= pageCount()"
            aria-label="Next page"
            (click)="go(page() + 1)"
          >
            <svg lucideChevronRight class="h-4 w-4"></svg>
          </button>
        </div>
      </div>
    }
  `,
})
export class PaginationComponent {
  readonly page = input.required<number>();
  readonly total = input.required<number>();
  readonly pageSize = input(8);
  readonly pageChange = output<number>();

  readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.total() / Math.max(1, this.pageSize())))
  );
  readonly from = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1
  );
  readonly to = computed(() =>
    Math.min(this.total(), this.page() * this.pageSize())
  );

  readonly pages = computed<(number | 0)[]>(() => {
    const count = this.pageCount();
    const current = this.page();
    if (count <= 7)
      return Array.from({ length: count }, (_, index) => index + 1);

    const result: (number | 0)[] = [1];
    if (current > 3) result.push(0);
    const start = Math.max(2, current - 1);
    const end = Math.min(count - 1, current + 1);
    for (let value = start; value <= end; value++) result.push(value);
    if (current < count - 2) result.push(0);
    result.push(count);
    return result;
  });

  go(page: number) {
    const clamped = Math.min(this.pageCount(), Math.max(1, page));
    if (clamped !== this.page()) this.pageChange.emit(clamped);
  }
}
