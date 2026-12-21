import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import type { MenuItem } from '../../../common';
import {
  AuthService,
  DataService,
  DEFAULT_BRAND,
  NotifyService,
  StorageService,
  ThemeService,
} from '../../services';
import { MenuComponent } from './menu.component';

describe('MenuComponent', () => {
  let menu$: BehaviorSubject<MenuItem[]>;
  let isOwner$: BehaviorSubject<boolean>;
  let settings$: BehaviorSubject<typeof DEFAULT_BRAND>;
  let dataStub: {
    menu$: BehaviorSubject<MenuItem[]>;
    menu: MenuItem[];
    addMenuItem: jasmine.Spy;
    updateMenuItem: jasmine.Spy;
    toggleAvailability: jasmine.Spy;
    removeMenuItem: jasmine.Spy;
    ngOnDestroy: jasmine.Spy;
  };
  let authDestroySpy: jasmine.Spy;
  let apiFetchSpy: jasmine.Spy;
  let notifySpy: jasmine.SpyObj<NotifyService>;
  let storageSpy: jasmine.SpyObj<StorageService>;

  const item: MenuItem = {
    id: 'm1',
    name: 'Nyama',
    description: 'Beef',
    category: 'Mains',
    price: 800,
    available: true,
    chefName: 'Chef A',
    imageUrl: '',
  };

  beforeEach(() => {
    menu$ = new BehaviorSubject<MenuItem[]>([item]);
    isOwner$ = new BehaviorSubject(true);
    settings$ = new BehaviorSubject({ ...DEFAULT_BRAND });
    dataStub = {
      menu$,
      get menu() {
        return menu$.value;
      },
      addMenuItem: jasmine.createSpy('addMenuItem').and.resolveTo(),
      updateMenuItem: jasmine.createSpy('updateMenuItem').and.resolveTo(),
      toggleAvailability: jasmine
        .createSpy('toggleAvailability')
        .and.resolveTo(),
      removeMenuItem: jasmine.createSpy('removeMenuItem').and.resolveTo(),
      ngOnDestroy: jasmine.createSpy('dataNgOnDestroy'),
    };
    authDestroySpy = jasmine.createSpy('authNgOnDestroy');
    apiFetchSpy = jasmine.createSpy('apiFetch').and.resolveTo({
      users: [
        {
          name: 'Chef Bob',
          email: 'chef@example.com',
          role: 'chef',
          status: 'hired',
          on_leave: false,
        },
        {
          name: 'Waiter Sam',
          email: 'waiter@example.com',
          role: 'waiter',
          status: 'hired',
          on_leave: false,
        },
      ],
    });
    notifySpy = jasmine.createSpyObj('NotifyService', [
      'success',
      'error',
      'info',
    ]);
    storageSpy = jasmine.createSpyObj('StorageService', ['upload']);
    storageSpy.upload.and.resolveTo('https://cdn.example.com/food.png');

    TestBed.configureTestingModule({
      imports: [MenuComponent],
      providers: [
        provideRouter([]),
        { provide: DataService, useValue: dataStub },
        {
          provide: AuthService,
          useValue: {
            isOwner$,
            get isOwner() {
              return isOwner$.value;
            },
            apiFetch: apiFetchSpy,
            ngOnDestroy: authDestroySpy,
          },
        },
        {
          provide: ThemeService,
          useValue: {
            settings$,
            get current() {
              return settings$.value;
            },
          },
        },
        { provide: NotifyService, useValue: notifySpy },
        { provide: StorageService, useValue: storageSpy },
      ],
    });
  });

  it('tracks canManage from auth.isOwner$ and validates save()', async () => {
    const fixture = TestBed.createComponent(MenuComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(comp.canManage()).toBeTrue();
    isOwner$.next(false);
    fixture.detectChanges();
    expect(comp.canManage()).toBeFalse();

    await comp.save();
    expect(comp.error()).toBe('Name is required.');

    comp.form.name = 'Chapati';
    await comp.save();
    expect(comp.error()).toBe('Category is required.');

    comp.form.category = 'Sides';
    comp.form.price = 0;
    await comp.save();
    expect(comp.error()).toBe('Price must be greater than 0.');
  });

  it('adds, edits, cancels edit, toggles, and removes menu items', async () => {
    const comp = TestBed.createComponent(MenuComponent).componentInstance;

    comp.form = {
      name: ' Chapati ',
      description: 'Soft',
      category: 'Sides',
      price: 50,
      available: true,
      chefName: '',
      imageUrl: '',
    };
    await comp.save();
    expect(dataStub.addMenuItem).toHaveBeenCalledWith(
      jasmine.objectContaining({
        name: 'Chapati',
        chefName: 'Unassigned',
        price: 50,
      })
    );

    comp.edit(item);
    expect(comp.editingId()).toBe('m1');
    comp.form.price = 850;
    await comp.save();
    expect(dataStub.updateMenuItem).toHaveBeenCalledWith(
      'm1',
      jasmine.objectContaining({ price: 850 })
    );
    expect(comp.editingId()).toBeNull();

    comp.edit(item);
    comp.cancelEdit();
    expect(comp.editingId()).toBeNull();

    await comp.toggle('m1');
    expect(dataStub.toggleAvailability).toHaveBeenCalledWith('m1');

    spyOn(window, 'confirm').and.returnValue(true);
    await comp.remove('m1');
    expect(dataStub.removeMenuItem).toHaveBeenCalledWith('m1');
  });

  it('uploads image and copies menu URL', async () => {
    const comp = TestBed.createComponent(MenuComponent).componentInstance;
    const file = new File(['img'], 'dish.png', { type: 'image/png' });
    const input = document.createElement('input');
    input.type = 'file';
    Object.defineProperty(input, 'files', { value: [file] });

    await comp.uploadImage({ target: input } as unknown as Event);
    expect(storageSpy.upload).toHaveBeenCalled();
    expect(comp.form.imageUrl).toBe('https://cdn.example.com/food.png');

    spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    await comp.copyUrl();
    expect(comp.copied()).toBeTrue();
  });

  it('uses dark-green page title class, exposes searchable category/chef options, and calls service ngOnDestroy', async () => {
    const fixture = TestBed.createComponent(MenuComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 10));
    fixture.detectChanges();

    const h1 = fixture.nativeElement.querySelector('h1') as HTMLElement;
    expect(h1.classList.contains('ui-page-title')).toBeTrue();
    expect(comp.categoryOptions().map((o) => o.value)).toContain('Mains');
    expect(comp.chefOptions().map((o) => o.value)).toContain('Chef Bob');
    expect(comp.chefOptions().map((o) => o.value)).not.toContain('Waiter Sam');
    expect(fixture.nativeElement.querySelector('#menu-cat')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#menu-chef')).not.toBeNull();

    fixture.destroy();
    expect(authDestroySpy).toHaveBeenCalled();
    expect(dataStub.ngOnDestroy).toHaveBeenCalled();
  });
});
