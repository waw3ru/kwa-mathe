import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';

import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  void auth.fetchUser();

  if (!auth.ready()) await auth.init();
  if (auth.user()) return true;
  return router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  void auth.fetchUser();

  if (!auth.ready()) await auth.init();
  if (!auth.user()) return true;
  return router.createUrlTree(['/']);
};

export const roleGuard = (
  roles: ('owner' | 'waiter' | 'chef')[]
): CanActivateFn => {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    void auth.fetchUser();

    if (!auth.ready()) await auth.init();
    if (!auth.user()) return router.createUrlTree(['/login']);
    if (roles.includes(auth.role())) return true;
    return router.createUrlTree(['/']);
  };
};

export const passwordSetGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  void auth.fetchUser();

  if (!auth.ready()) await auth.init();
  if (!auth.user()) return router.createUrlTree(['/login']);
  if (auth.mustSetPassword()) return router.createUrlTree(['/set-password']);
  return true;
};
