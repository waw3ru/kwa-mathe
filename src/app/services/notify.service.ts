import { Injectable, signal } from '@angular/core';

export interface Notice {
  id: string;
  type: 'info' | 'success' | 'error';
  message: string;
}

@Injectable({ providedIn: 'root' })
export class NotifyService {
  readonly notices = signal<Notice[]>([]);

  show(message: string, type: Notice['type'] = 'info') {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.notices.update((n) => [...n, { id, type, message }]);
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
    this.notices.update((n) => n.filter((x) => x.id !== id));
  }

  clear() {
    this.notices.set([]);
  }
}
