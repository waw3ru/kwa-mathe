import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: '/dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then(
        (m) => m.DashboardComponent
      ),
    title: 'Dashboard | Kwa Mathe',
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./pages/orders/orders.component').then((m) => m.OrdersComponent),
    title: 'Orders | Kwa Mathe',
  },
  {
    path: 'kitchen',
    loadComponent: () =>
      import('./pages/kitchen/kitchen.component').then(
        (m) => m.KitchenComponent
      ),
    title: 'Kitchen | Kwa Mathe',
  },
  {
    path: 'menu',
    loadComponent: () =>
      import('./pages/menu/menu.component').then((m) => m.MenuComponent),
    title: 'Menu | Kwa Mathe',
  },
  {
    path: 'menu/print',
    loadComponent: () =>
      import('./pages/menu/menu-print.component').then(
        (m) => m.MenuPrintComponent
      ),
    title: 'Printable Menu | Kwa Mathe',
  },
  {
    path: 'payments',
    loadComponent: () =>
      import('./pages/payments/payments.component').then(
        (m) => m.PaymentsComponent
      ),
    title: 'Payments | Kwa Mathe',
  },
  {
    path: 'feedback',
    loadComponent: () =>
      import('./pages/feedback/feedback.component').then(
        (m) => m.FeedbackComponent
      ),
    title: 'Feedback | Kwa Mathe',
  },
  { path: '**', redirectTo: '/dashboard' },
];
