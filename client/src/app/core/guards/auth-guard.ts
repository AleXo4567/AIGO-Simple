import { inject } from '@angular/core';
import { Router, CanMatchFn } from '@angular/router';
import { Auth } from '../services/auth';
export const authGuard: CanMatchFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  return await auth.isAuthenticated() ? true : router.createUrlTree(['/auth/login']);
};
