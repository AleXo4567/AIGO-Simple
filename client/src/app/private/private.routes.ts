import { Routes } from '@angular/router';
import { MainLayout } from './layout/main-layout/main-layout';

export const PRIVATE_ROUTES: Routes = [
  {
    path: '',
    component: MainLayout,
    children: [
      { path: '', redirectTo: 'chat', pathMatch: 'full' },
      { path: 'chat', loadComponent: () => import('./pages/chat/chat').then(m => m.Chat) },

      { path: 'dashboard', loadComponent: () => import('./pages/dashboard/dashboard').then(m => m.Dashboard) },
      { path: 'tasks', loadComponent: () => import('./pages/tasks/task-list/task-list').then(m => m.TaskList) },
      { path: 'tasks/:id', loadComponent: () => import('./pages/tasks/task-details/task-details').then(m => m.TaskDetails) }
    ]
  }
];
