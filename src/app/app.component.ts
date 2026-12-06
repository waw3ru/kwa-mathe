import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ThemeService } from './services/theme.service';
import { InstallPromptComponent } from './ui/install-prompt.component';

@Component({
  selector: 'mathe-root',
  standalone: true,
  imports: [RouterOutlet, InstallPromptComponent],
  template: `
    <router-outlet />
    <mathe-install-prompt />
  `,
})
export class AppComponent {
  // ensure theme + dark mode are applied on boot
  private readonly _theme = inject(ThemeService);
}
