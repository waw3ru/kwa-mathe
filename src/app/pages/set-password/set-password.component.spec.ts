import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { AuthService } from '../../services';
import { SetPasswordComponent } from './set-password.component';

describe('SetPasswordComponent', () => {
  let router: Router;
  let updatePasswordSpy: jasmine.Spy;
  let authDestroySpy: jasmine.Spy;

  beforeEach(() => {
    updatePasswordSpy = jasmine.createSpy('updatePassword').and.resolveTo();
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');

    TestBed.configureTestingModule({
      imports: [SetPasswordComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            updatePassword: updatePasswordSpy,
            ngOnDestroy: authDestroySpy,
          },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('validates all 5 password rules', () => {
    const comp =
      TestBed.createComponent(SetPasswordComponent).componentInstance;

    comp.password = 'short1A!';
    comp.confirm = 'short1A!';
    expect(comp.hasMinLen()).toBeFalse();
    expect(comp.valid()).toBeFalse();

    comp.password = 'LongPass1!';
    comp.confirm = 'LongPass1!';
    expect(comp.hasMinLen()).toBeTrue();
    expect(comp.hasTwoNumbers()).toBeFalse();

    comp.password = 'longpass12!';
    comp.confirm = 'longpass12!';
    expect(comp.hasTwoNumbers()).toBeTrue();
    expect(comp.hasUpper()).toBeFalse();

    comp.password = 'Longpass12';
    comp.confirm = 'Longpass12';
    expect(comp.hasUpper()).toBeTrue();
    expect(comp.hasSymbol()).toBeFalse();

    comp.password = 'Longpass12!';
    comp.confirm = 'Different12!';
    expect(comp.hasSymbol()).toBeTrue();
    expect(comp.matches()).toBeFalse();

    comp.confirm = 'Longpass12!';
    expect(comp.valid()).toBeTrue();
  });

  it('shows error on invalid submit and navigates to /home on valid submit', async () => {
    const navSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const comp =
      TestBed.createComponent(SetPasswordComponent).componentInstance;

    await comp.submit();
    expect(comp.error()).toBe('Please meet all password requirements.');
    expect(updatePasswordSpy).not.toHaveBeenCalled();

    comp.password = 'StrongPass12!';
    comp.confirm = 'StrongPass12!';
    await comp.submit();
    expect(updatePasswordSpy).toHaveBeenCalledWith('StrongPass12!');
    expect(navSpy).toHaveBeenCalledWith('/home');
    expect(comp.loading()).toBeFalse();
  });

  it('displays error when updatePassword fails', async () => {
    updatePasswordSpy.and.rejectWith(new Error('Update failed'));
    const comp =
      TestBed.createComponent(SetPasswordComponent).componentInstance;
    comp.password = 'StrongPass12!';
    comp.confirm = 'StrongPass12!';

    await comp.submit();
    expect(comp.error()).toBe('Update failed');
    expect(comp.loading()).toBeFalse();
  });

  it('uses dark-green page title class and calls auth.ngOnDestroy', () => {
    const fixture = TestBed.createComponent(SetPasswordComponent);
    fixture.detectChanges();
    expect(
      fixture.nativeElement
        .querySelector('h1')
        ?.classList.contains('ui-page-title')
    ).toBeTrue();

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
  });
});
