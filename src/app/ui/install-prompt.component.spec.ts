import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { DEFAULT_BRAND, ThemeService } from '../services';
import { InstallPromptComponent } from './install-prompt.component';

describe('InstallPromptComponent', () => {
  let settings$: BehaviorSubject<typeof DEFAULT_BRAND>;

  beforeEach(() => {
    localStorage.clear();
    settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });

    TestBed.configureTestingModule({
      imports: [InstallPromptComponent],
      providers: [
        {
          provide: ThemeService,
          useValue: {
            settings$,
            get current() {
              return settings$.value;
            },
          },
        },
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows prompt after delay on beforeinstallprompt and installs when accepted', fakeAsync(async () => {
    const fixture = TestBed.createComponent(InstallPromptComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const promptSpy = jasmine.createSpy('prompt').and.resolveTo();
    const event = Object.assign(new Event('beforeinstallprompt'), {
      prompt: promptSpy,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    spyOn(event, 'preventDefault');

    window.dispatchEvent(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(component.canInstall()).toBeTrue();
    expect(component.visible()).toBeFalse();

    tick(3500);
    expect(component.visible()).toBeTrue();

    await component.install();
    expect(promptSpy).toHaveBeenCalled();
    expect(component.visible()).toBeFalse();
    expect(component.canInstall()).toBeFalse();
  }));

  it('keeps prompt hidden when dismissed within the last 7 days', fakeAsync(() => {
    localStorage.setItem('km-install-dismissed-at', String(Date.now()));
    const fixture = TestBed.createComponent(InstallPromptComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const event = Object.assign(new Event('beforeinstallprompt'), {
      prompt: jasmine.createSpy('prompt').and.resolveTo(),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    });
    window.dispatchEvent(event);
    tick(4000);

    expect(component.canInstall()).toBeFalse();
    expect(component.visible()).toBeFalse();
  }));

  it('dismiss() hides prompt and saves timestamp', () => {
    const fixture = TestBed.createComponent(InstallPromptComponent);
    const component = fixture.componentInstance;
    component.visible.set(true);

    component.dismiss();
    expect(component.visible()).toBeFalse();
    expect(
      Number(localStorage.getItem('km-install-dismissed-at'))
    ).toBeGreaterThan(0);
  });

  it('removes window listeners on destroy', fakeAsync(() => {
    const fixture = TestBed.createComponent(InstallPromptComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    fixture.destroy();

    const event = Object.assign(new Event('beforeinstallprompt'), {
      prompt: jasmine.createSpy('prompt').and.resolveTo(),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    });
    window.dispatchEvent(event);
    tick(4000);

    expect(component.canInstall()).toBeFalse();
    expect(component.visible()).toBeFalse();
  }));
});
