import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideMoon, LucideSun } from '@lucide/angular';

import { ThemeService } from '../services/theme.service';

@Component({
  selector: 'mathe-theme-toggle',
  standalone: true,
  imports: [LucideMoon, LucideSun],
  template: `
    <button
      type="button"
      class="ui-btn-ghost !px-2.5 !py-2"
      [attr.aria-label]="
        isDark() ? 'Switch to light mode' : 'Switch to dark mode'
      "
      [attr.title]="isDark() ? 'Light mode' : 'Dark mode'"
      (click)="theme.toggleMode()"
    >
      @if (isDark()) {
        <svg lucideSun class="h-5 w-5"></svg>
      } @else {
        <svg lucideMoon class="h-5 w-5"></svg>
      }
    </button>
  `,
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);
  readonly mode = toSignal(this.theme.mode$, {
    initialValue: this.theme.mode,
  });
  readonly isDark = computed(() => this.mode() === 'dark');
}
