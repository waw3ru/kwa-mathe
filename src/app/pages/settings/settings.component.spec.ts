import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import {
  AuthService,
  DataService,
  DEFAULT_BRAND,
  NotifyService,
  StorageService,
  ThemeService,
} from '../../services';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  let apiFetchSpy: jasmine.Spy;
  let authDestroySpy: jasmine.Spy;
  let dataDestroySpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;
  let storageSpy: jasmine.SpyObj<StorageService>;
  let themeSpy: {
    current: typeof DEFAULT_BRAND;
    save: jasmine.Spy;
    reset: jasmine.Spy;
  };
  let online$: BehaviorSubject<boolean>;
  let pendingCount$: BehaviorSubject<number>;

  const sampleUser = {
    id: 'u1',
    email: 'staff@example.com',
    name: 'Jane',
    role: 'waiter' as const,
    status: 'hired' as const,
    on_leave: false,
    created_at: null,
    last_sign_in_at: null,
  };

  beforeEach(() => {
    apiFetchSpy = jasmine
      .createSpy('apiFetch')
      .and.resolveTo({ users: [sampleUser] });
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');
    dataDestroySpy = jasmine.createSpy('dataNgOnDestroy');
    notifySpy = jasmine.createSpyObj('NotifyService', [
      'success',
      'error',
      'info',
    ]);
    storageSpy = jasmine.createSpyObj('StorageService', ['upload']);
    storageSpy.upload.and.resolveTo('https://cdn.example.com/logo.png');
    themeSpy = {
      current: { ...DEFAULT_BRAND },
      save: jasmine.createSpy('save').and.resolveTo(),
      reset: jasmine.createSpy('reset').and.resolveTo(),
    };
    online$ = new BehaviorSubject(true);
    pendingCount$ = new BehaviorSubject(0);

    TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        {
          provide: AuthService,
          useValue: { apiFetch: apiFetchSpy, ngOnDestroy: authDestroySpy },
        },
        { provide: NotifyService, useValue: notifySpy },
        { provide: StorageService, useValue: storageSpy },
        { provide: ThemeService, useValue: themeSpy },
        {
          provide: DataService,
          useValue: {
            online$,
            pendingCount$,
            get online() {
              return online$.value;
            },
            get pendingCount() {
              return pendingCount$.value;
            },
            ngOnDestroy: dataDestroySpy,
          },
        },
      ],
    });
  });

  it('loads users on init', async () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    await new Promise((r) => setTimeout(r, 10));

    expect(apiFetchSpy).toHaveBeenCalledWith('/users');
    expect(fixture.componentInstance.users()).toEqual([sampleUser]);
  });

  it('validates and invites a staff member', async () => {
    const comp = TestBed.createComponent(SettingsComponent).componentInstance;
    apiFetchSpy.calls.reset();

    await comp.invite();
    expect(comp.teamError()).toBe('Name and email are required.');

    comp.inviteName = 'Bob';
    comp.inviteEmail = 'bob@example.com';
    comp.setInviteRole('chef');
    await comp.invite();

    expect(apiFetchSpy).toHaveBeenCalledWith('/users/invite', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Bob',
        email: 'bob@example.com',
        role: 'chef',
      }),
    });
    expect(notifySpy.success).toHaveBeenCalledWith('Invite sent.');
    expect(comp.inviteName).toBe('');
  });

  it('updates and soft-deletes users', async () => {
    const comp = TestBed.createComponent(SettingsComponent).componentInstance;
    apiFetchSpy.calls.reset();

    await comp.updateUser(sampleUser, { on_leave: true });
    expect(apiFetchSpy).toHaveBeenCalledWith('/users/u1', {
      method: 'PATCH',
      body: JSON.stringify({ on_leave: true }),
    });

    spyOn(window, 'confirm').and.returnValue(true);
    await comp.fireUser(sampleUser);
    expect(apiFetchSpy).toHaveBeenCalledWith('/users/u1', { method: 'DELETE' });
  });

  it('uploads logo, validates URL on saveBrand, resets brand, and computes initials', async () => {
    const comp = TestBed.createComponent(SettingsComponent).componentInstance;
    expect(comp.logoInitials()).toBe('KM');

    const file = new File(['svg'], 'logo.svg', { type: 'image/svg+xml' });
    const input = document.createElement('input');
    input.type = 'file';
    Object.defineProperty(input, 'files', { value: [file] });
    await comp.uploadLogo({ target: input } as unknown as Event);
    expect(comp.brand.logoUrl).toBe('https://cdn.example.com/logo.png');

    comp.brand.logoUrl = 'javascript:alert(1)';
    await comp.saveBrand();
    expect(themeSpy.save).not.toHaveBeenCalled();
    expect(notifySpy.error).toHaveBeenCalled();

    comp.brand.logoUrl = 'https://cdn.example.com/logo.png';
    await comp.saveBrand();
    expect(themeSpy.save).toHaveBeenCalled();

    await comp.resetBrand();
    expect(themeSpy.reset).toHaveBeenCalled();
    expect(comp.brand).toEqual(DEFAULT_BRAND);
  });

  it('uses dark-green page title class, filters users, surfaces load errors, and calls service ngOnDestroy', async () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));
    fixture.detectChanges();

    expect(
      fixture.nativeElement
        .querySelector('h1')
        ?.classList.contains('ui-page-title')
    ).toBeTrue();
    expect(comp.usersLoading()).toBeFalse();
    expect(comp.filteredUsers().length).toBe(1);

    comp.userSearch.set('nomatch');
    expect(comp.filteredUsers().length).toBe(0);
    comp.userSearch.set('jane');
    expect(comp.filteredUsers().length).toBe(1);

    apiFetchSpy.and.rejectWith(new Error('Function unavailable'));
    await comp.loadUsers();
    expect(comp.usersError()).toBe('Function unavailable');

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
    expect(dataDestroySpy).toHaveBeenCalled();
  });
});
