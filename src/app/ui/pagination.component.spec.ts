import { TestBed } from '@angular/core/testing';

import { PaginationComponent } from './pagination.component';

describe('PaginationComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PaginationComponent] });
  });

  it('hides pagination controls when there is only one page', () => {
    const fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('page', 1);
    fixture.componentRef.setInput('total', 5);
    fixture.componentRef.setInput('pageSize', 8);
    fixture.detectChanges();

    expect(fixture.componentInstance.pageCount()).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('calculates from, to, pageCount, and emits clamped pageChange events', () => {
    const fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('page', 2);
    fixture.componentRef.setInput('total', 20);
    fixture.componentRef.setInput('pageSize', 8);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.pageCount()).toBe(3);
    expect(comp.from()).toBe(9);
    expect(comp.to()).toBe(16);
    expect(comp.pages()).toEqual([1, 2, 3]);

    const emitted: number[] = [];
    comp.pageChange.subscribe((p) => emitted.push(p));

    comp.go(99);
    comp.go(0);
    comp.go(2); // unchanged, should not emit
    expect(emitted).toEqual([3, 1]);
  });

  it('generates ellipses when pageCount exceeds 7', () => {
    const fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('page', 5);
    fixture.componentRef.setInput('total', 100);
    fixture.componentRef.setInput('pageSize', 10);
    fixture.detectChanges();

    expect(fixture.componentInstance.pages()).toEqual([1, 0, 4, 5, 6, 0, 10]);
  });
});
