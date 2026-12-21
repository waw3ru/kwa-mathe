import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';

import type { AppRole } from '../services/auth.service';
import { AuthService } from '../services/auth.service';

export const rootRedirectGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.init();
  if (!auth.user) return router.createUrlTree(['/order']);
  if (auth.mustSetPassword) return router.createUrlTree(['/set-password']);
  return router.createUrlTree(['/home']);
};

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.init();
  if (auth.user) return true;
  return router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.init();
  if (!auth.user) return true;
  return router.createUrlTree(['/home']);
};

export const roleGuard = (roles: AppRole[]): CanActivateFn => {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    await auth.init();
    if (!auth.user) return router.createUrlTree(['/login']);
    if (roles.includes(auth.role)) return true;
    return router.createUrlTree(['/home']);
  };
};

export const passwordSetGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.init();
  if (!auth.user) return router.createUrlTree(['/login']);
  if (auth.mustSetPassword) return router.createUrlTree(['/set-password']);
  return true;
};
