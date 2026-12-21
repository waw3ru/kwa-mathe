import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import type { ThemeMode } from '../services';
import { ThemeService } from '../services';
import { ThemeToggleComponent } from './theme-toggle.component';

describe('ThemeToggleComponent', () => {
  let mode$: BehaviorSubject<ThemeMode>;
  let toggleModeSpy: jasmine.Spy;

  beforeEach(() => {
    mode$ = new BehaviorSubject<ThemeMode>('light');
    toggleModeSpy = jasmine.createSpy('toggleMode').and.callFake(() => {
      mode$.next(mode$.value === 'dark' ? 'light' : 'dark');
    });

    TestBed.configureTestingModule({
      imports: [ThemeToggleComponent],
      providers: [
        {
          provide: ThemeService,
          useValue: {
            mode$,
            get mode() {
              return mode$.value;
            },
            toggleMode: toggleModeSpy,
          },
        },
      ],
    });
  });

  it('reacts to mode$ changes and toggles mode on click', () => {
    const fixture = TestBed.createComponent(ThemeToggleComponent);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button'
    ) as HTMLButtonElement;

    expect(button.getAttribute('aria-label')).toBe('Switch to dark mode');
    button.click();
    fixture.detectChanges();

    expect(toggleModeSpy).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.isDark()).toBeTrue();
    expect(button.getAttribute('aria-label')).toBe('Switch to light mode');
  });
});
