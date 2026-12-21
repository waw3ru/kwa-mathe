import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { AppComponent } from './app.component';
import { DEFAULT_BRAND, ThemeService } from './services';

describe('AppComponent', () => {
  it('creates the app, injects ThemeService, and renders router-outlet and install prompt', () => {
    const settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });
    const themeStub = {
      settings$,
      current: settings$.value,
      settings: settings$.value,
    };

    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        { provide: ThemeService, useValue: themeStub },
      ],
    });

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance).toBeTruthy();
    expect(el.querySelector('router-outlet')).not.toBeNull();
    expect(el.querySelector('mathe-install-prompt')).not.toBeNull();
  });
});
