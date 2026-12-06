import { Component, inject } from '@angular/core';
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
        theme.isDark ? 'Switch to light mode' : 'Switch to dark mode'
      "
      [attr.title]="theme.isDark ? 'Light mode' : 'Dark mode'"
      (click)="theme.toggleMode()"
    >
      @if (theme.isDark) {
        <svg lucideSun class="h-5 w-5"></svg>
      } @else {
        <svg lucideMoon class="h-5 w-5"></svg>
      }
    </button>
  `,
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);
}
