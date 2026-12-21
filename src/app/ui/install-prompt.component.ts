import type { OnDestroy, OnInit } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideDownload, LucideMonitorDown, LucideX } from '@lucide/angular';

import { ThemeService } from '../services/theme.service';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'km-install-dismissed-at';
const WEEK = 7 * 24 * 60 * 60 * 1000;

@Component({
  selector: 'mathe-install-prompt',
  standalone: true,
  imports: [LucideDownload, LucideMonitorDown, LucideX],
  template: `
    @if (visible()) {
      <div
        class="fixed inset-x-3 bottom-24 z-[60] animate-fade-in sm:left-auto sm:right-4 sm:w-96 md:bottom-4"
        role="dialog"
        aria-modal="false"
        aria-labelledby="install-title"
      >
        <div
          class="rounded-2xl border bg-[hsl(var(--popover))] p-4 text-[hsl(var(--popover-foreground))]"
        >
          <div class="flex items-start gap-3">
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl"
              [style.background]="brand().primaryColor"
              style="color:#f6f3ea"
            >
              @if (brand().logoUrl) {
                <img
                  [src]="brand().logoUrl"
                  alt=""
                  class="h-full w-full object-cover"
                />
              } @else {
                <svg lucideMonitorDown class="h-5 w-5"></svg>
              }
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-start justify-between gap-2">
                <h2 id="install-title" class="text-sm font-bold">
                  Install {{ brand().brandName }}
                </h2>
                <button
                  type="button"
                  class="ui-btn-ghost !p-1"
                  aria-label="Dismiss install prompt"
                  (click)="dismiss()"
                >
                  <svg lucideX class="h-4 w-4"></svg>
                </button>
              </div>
              <p class="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Add the app to your home screen for faster, full-screen access
                and offline support.
              </p>

              @if (iosInstructions()) {
                <p
                  class="mt-2 rounded-lg bg-[hsl(var(--muted))] px-2.5 py-2 text-[11px]"
                >
                  On iPhone: tap <strong>Share</strong> then
                  <strong>Add to Home Screen</strong>.
                </p>
              }

              <div class="mt-3 flex gap-2">
                @if (canInstall()) {
                  <button
                    type="button"
                    class="ui-btn !px-3 !py-2 text-xs"
                    (click)="install()"
                  >
                    <svg lucideDownload class="h-4 w-4"></svg>
                    Install app
                  </button>
                }
                <button
                  type="button"
                  class="ui-btn-secondary !px-3 !py-2 text-xs"
                  (click)="dismiss()"
                >
                  Not now
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class InstallPromptComponent implements OnInit, OnDestroy {
  readonly theme = inject(ThemeService);
  readonly brand = toSignal(this.theme.settings$, {
    initialValue: this.theme.current,
  });
  readonly visible = signal(false);
  readonly canInstall = signal(false);
  readonly iosInstructions = signal(false);

  private deferredEvent: BeforeInstallPromptEvent | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private readonly onBeforeInstall = (event: Event) => {
    event.preventDefault();
    this.deferredEvent = event as BeforeInstallPromptEvent;
    this.canInstall.set(true);
    this.maybeShow();
  };

  private readonly onInstalled = () => {
    this.visible.set(false);
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  };

  ngOnInit() {
    if (this.isStandalone()) return;
    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    if (Date.now() - dismissedAt < WEEK) return;

    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua);
    if (isIos) {
      this.iosInstructions.set(true);
      this.maybeShow();
    }

    window.addEventListener('beforeinstallprompt', this.onBeforeInstall);
    window.addEventListener('appinstalled', this.onInstalled);
  }

  ngOnDestroy() {
    window.removeEventListener('beforeinstallprompt', this.onBeforeInstall);
    window.removeEventListener('appinstalled', this.onInstalled);
    if (this.timer) clearTimeout(this.timer);
  }

  async install() {
    const event = this.deferredEvent;
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') {
      this.visible.set(false);
    }
    this.deferredEvent = null;
    this.canInstall.set(false);
  }

  dismiss() {
    this.visible.set(false);
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  }

  private maybeShow() {
    if (this.isStandalone() || this.visible()) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.visible.set(true), 3500);
  }

  private isStandalone(): boolean {
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true
    );
  }
}
