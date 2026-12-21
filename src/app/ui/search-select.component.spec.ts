import { TestBed } from '@angular/core/testing';

import type { SelectOption } from './search-select.component';
import { SearchSelectComponent } from './search-select.component';

describe('SearchSelectComponent', () => {
  const options: SelectOption[] = [
    { value: 'a', label: 'Ugali', hint: 'Classic maize meal' },
    { value: 'b', label: 'Pilau', hint: 'Spiced rice' },
    { value: 'c', label: 'Chai', hint: 'Hot tea' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SearchSelectComponent] });
  });

  it('supports ControlValueAccessor callbacks and filtering', () => {
    const fixture = TestBed.createComponent(SearchSelectComponent);
    fixture.componentRef.setInput('options', options);
    const comp = fixture.componentInstance;

    const onChange = jasmine.createSpy('onChange');
    const onTouched = jasmine.createSpy('onTouched');
    comp.registerOnChange(onChange);
    comp.registerOnTouched(onTouched);
    comp.writeValue('b');
    fixture.detectChanges();

    expect(comp.selectedLabel()).toBe('Pilau');

    comp.toggle();
    expect(comp.open()).toBeTrue();

    comp.query.set('maize');
    expect(comp.filtered()).toEqual([options[0]]);

    comp.choose(options[2]);
    expect(comp.value()).toBe('c');
    expect(onChange).toHaveBeenCalledWith('c');
    expect(onTouched).toHaveBeenCalled();
    expect(comp.open()).toBeFalse();
  });

  it('ignores toggle when disabled and closes on Escape', () => {
    const fixture = TestBed.createComponent(SearchSelectComponent);
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('disabled', true);
    const comp = fixture.componentInstance;

    comp.toggle();
    expect(comp.open()).toBeFalse();

    fixture.componentRef.setInput('disabled', false);
    comp.toggle();
    expect(comp.open()).toBeTrue();

    comp.onEscape();
    expect(comp.open()).toBeFalse();
  });

  it('supports allowCustom for adding/displaying custom values and Enter selection', () => {
    const fixture = TestBed.createComponent(SearchSelectComponent);
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('allowCustom', true);
    const comp = fixture.componentInstance;

    const onChange = jasmine.createSpy('onChange');
    comp.registerOnChange(onChange);

    comp.writeValue('Specials');
    fixture.detectChanges();
    expect(comp.selectedLabel()).toBe('Specials');

    comp.toggle();
    comp.query.set('Grill');
    expect(comp.canAddCustom()).toBeTrue();

    const preventDefault = jasmine.createSpy('preventDefault');
    comp.onEnter({ preventDefault } as unknown as Event);
    expect(preventDefault).toHaveBeenCalled();
    expect(comp.value()).toBe('Grill');
    expect(onChange).toHaveBeenCalledWith('Grill');
    expect(comp.open()).toBeFalse();
  });
});
