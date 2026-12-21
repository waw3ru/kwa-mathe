import { Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { BehaviorSubject } from 'rxjs';

export interface Notice {
  id: string;
  type: 'info' | 'success' | 'error';
  message: string;
}

@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly noticesSubject = new BehaviorSubject<Notice[]>([]);
  readonly notices$: Observable<Notice[]> = this.noticesSubject.asObservable();

  get notices(): Notice[] {
    return this.noticesSubject.value;
  }

  show(message: string, type: Notice['type'] = 'info') {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.noticesSubject.next([
      ...this.noticesSubject.value,
      { id, type, message },
    ]);
    setTimeout(() => this.dismiss(id), 3500);
  }

  success(message: string) {
    this.show(message, 'success');
  }
  error(message: string) {
    this.show(message, 'error');
  }
  info(message: string) {
    this.show(message, 'info');
  }

  dismiss(id: string) {
    this.noticesSubject.next(
      this.noticesSubject.value.filter((x) => x.id !== id)
    );
  }

  clear() {
    this.noticesSubject.next([]);
  }
}
