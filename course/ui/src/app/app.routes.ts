import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./dashboard/dashboard').then((m) => m.Dashboard), title: 'Ledger course' },
  { path: 'lesson/:id', loadComponent: () => import('./lesson/lesson-page').then((m) => m.LessonPage) },
  { path: '**', redirectTo: '' },
];
