import { fakeAsync, TestBed, tick } from '@angular/core/testing';

import { NotifyService } from './notify.service';

describe('NotifyService', () => {
  let service: NotifyService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [NotifyService] });
    service = TestBed.inject(NotifyService);
  });

  it('shows info, success, and error notices and emits on notices$', fakeAsync(() => {
    const emissions: number[] = [];
    const sub = service.notices$.subscribe((list) =>
      emissions.push(list.length)
    );

    service.info('Info msg');
    service.success('Success msg');
    service.error('Error msg');

    expect(service.notices.length).toBe(3);
    expect(service.notices.map((n) => n.type)).toEqual([
      'info',
      'success',
      'error',
    ]);
    expect(emissions).toEqual([0, 1, 2, 3]);

    tick(3500);
    expect(service.notices.length).toBe(0);
    sub.unsubscribe();
  }));

  it('dismisses a single notice by id', fakeAsync(() => {
    service.show('First');
    service.show('Second');
    const firstId = service.notices[0].id;

    service.dismiss(firstId);
    expect(service.notices.length).toBe(1);
    expect(service.notices[0].message).toBe('Second');

    tick(3500);
  }));

  it('clears all notices', fakeAsync(() => {
    service.success('A');
    service.error('B');
    service.clear();

    expect(service.notices).toEqual([]);
    tick(3500);
  }));
});
