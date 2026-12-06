import {
  Component,
  computed,
  ElementRef,
  forwardRef,
  HostListener,
  inject,
  input,
  signal,
} from '@angular/core';
import type { ControlValueAccessor } from '@angular/forms';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { LucideCheck, LucideChevronDown, LucideSearch } from '@lucide/angular';

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

@Component({
  selector: 'mathe-search-select',
  standalone: true,
  imports: [LucideCheck, LucideChevronDown, LucideSearch],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SearchSelectComponent),
      multi: true,
    },
  ],
  template: `
    <div class="relative">
      <button
        type="button"
        class="ui-input flex items-center justify-between gap-2 text-left"
        [class.opacity-60]="disabled()"
        [attr.aria-expanded]="open()"
        aria-haspopup="listbox"
        (click)="toggle()"
      >
        <span class="truncate" [class.opacity-70]="!selectedLabel()">
          {{ selectedLabel() || placeholder() }}
        </span>
        <svg
          lucideChevronDown
          class="h-4 w-4 shrink-0 opacity-60 transition-transform"
          [class.rotate-180]="open()"
        ></svg>
      </button>

      @if (open()) {
        <div
          class="fixed inset-0 z-40"
          (click)="close()"
          aria-hidden="true"
        ></div>
        <div class="hlm-dropdown absolute z-50 mt-1 w-full p-1" role="listbox">
          <div class="flex items-center gap-2 border-b px-2 pb-2 pt-1">
            <svg lucideSearch class="h-4 w-4 opacity-60"></svg>
            <input
              #searchInput
              class="w-full bg-transparent text-sm outline-none"
              [placeholder]="searchPlaceholder()"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
              (keydown.escape)="close()"
            />
          </div>
          <div class="max-h-64 overflow-y-auto pt-1">
            @for (option of filtered(); track option.value) {
              <button
                type="button"
                class="hlm-dropdown-item rounded-lg"
                [attr.data-active]="option.value === value()"
                role="option"
                [attr.aria-selected]="option.value === value()"
                (click)="choose(option)"
              >
                <span class="flex-1 truncate">
                  {{ option.label }}
                  @if (option.hint) {
                    <span
                      class="block truncate text-[11px] text-[hsl(var(--muted-foreground))]"
                      >{{ option.hint }}</span
                    >
                  }
                </span>
                @if (option.value === value()) {
                  <svg lucideCheck class="h-4 w-4"></svg>
                }
              </button>
            } @empty {
              <p
                class="px-3 py-4 text-center text-xs text-[hsl(var(--muted-foreground))]"
              >
                No matches found
              </p>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class SearchSelectComponent implements ControlValueAccessor {
  readonly options = input<SelectOption[]>([]);
  readonly placeholder = input('Select an option');
  readonly searchPlaceholder = input('Search…');
  readonly disabled = input(false);

  readonly value = signal('');
  readonly open = signal(false);
  readonly query = signal('');

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.options();
    return this.options().filter((option) => {
      const haystack = `${option.label} ${option.hint ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  });

  readonly selectedLabel = computed(
    () =>
      this.options().find((option) => option.value === this.value())?.label ??
      ''
  );

  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }
  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(): void {
    // handled through the disabled input
  }

  toggle() {
    if (this.disabled()) return;
    this.open.update((value) => !value);
    if (this.open()) {
      this.query.set('');
      setTimeout(() => {
        const input = this.elementRef.nativeElement.querySelector(
          'input'
        ) as HTMLInputElement | null;
        input?.focus();
      });
    } else {
      this.onTouched();
    }
  }

  close() {
    if (!this.open()) return;
    this.open.set(false);
    this.onTouched();
  }

  choose(option: SelectOption) {
    this.value.set(option.value);
    this.onChange(option.value);
    this.close();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.close();
  }
}
