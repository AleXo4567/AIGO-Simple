import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';

export const routes: Routes = [
  // 1. Открытая часть (доступна всем)
  {
    path: '', pathMatch: 'full',
    loadChildren: () => import('./public/public.module').then(m => m.PublicModule)
  },

  // 2. Вход и регистрация
  {
    path: 'auth',
    loadChildren: () => import('./auth/auth.module').then(m => m.AuthModule)
  },

  // 3. Закрытая часть (только для авторизованных)
  {
    path: 'app',
    canMatch: [authGuard],
    loadChildren: () => import('./private/private.module').then(m => m.PrivateModule)
  },

  // Если URL не найден — на главную
  { path: '**', redirectTo: '' }
];
