import type { Routes } from '@angular/router';

import {
  authGuard,
  guestGuard,
  passwordSetGuard,
  roleGuard,
  rootRedirectGuard,
} from './guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [rootRedirectGuard],
    children: [],
  },
  {
    path: 'order',
    loadComponent: () =>
      import('./pages/public/public-layout.component').then(
        (m) => m.PublicLayoutComponent
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/public/public-order.component').then(
            (m) => m.PublicOrderComponent
          ),
        title: 'Order | Kwa Mathe',
      },
    ],
  },
  {
    path: 'track',
    loadComponent: () =>
      import('./pages/public/public-layout.component').then(
        (m) => m.PublicLayoutComponent
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/public/public-track.component').then(
            (m) => m.PublicTrackComponent
          ),
        title: 'Track Order | Kwa Mathe',
      },
      {
        path: ':code',
        loadComponent: () =>
          import('./pages/public/public-track.component').then(
            (m) => m.PublicTrackComponent
          ),
        title: 'Track Order | Kwa Mathe',
      },
    ],
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
    title: 'Sign in | Kwa Mathe',
  },
  {
    path: 'set-password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/set-password/set-password.component').then(
        (m) => m.SetPasswordComponent
      ),
    title: 'Set password | Kwa Mathe',
  },
  {
    path: '',
    canActivate: [authGuard, passwordSetGuard],
    loadComponent: () =>
      import('./pages/shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: 'home',
        loadComponent: () =>
          import('./pages/home/home.component').then((m) => m.HomeComponent),
        title: 'Home | Kwa Mathe',
      },
      {
        path: 'dashboard',
        canActivate: [roleGuard(['owner'])],
        loadComponent: () =>
          import('./pages/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent
          ),
        title: 'Dashboard | Kwa Mathe',
      },
      {
        path: 'orders',
        canActivate: [roleGuard(['owner', 'waiter'])],
        loadComponent: () =>
          import('./pages/orders/orders.component').then(
            (m) => m.OrdersComponent
          ),
        title: 'Orders | Kwa Mathe',
      },
      {
        path: 'deliveries',
        canActivate: [roleGuard(['owner', 'waiter'])],
        loadComponent: () =>
          import('./pages/deliveries/deliveries.component').then(
            (m) => m.DeliveriesComponent
          ),
        title: 'Deliveries | Kwa Mathe',
      },
      {
        path: 'kitchen',
        canActivate: [roleGuard(['owner', 'chef'])],
        loadComponent: () =>
          import('./pages/kitchen/kitchen.component').then(
            (m) => m.KitchenComponent
          ),
        title: 'Kitchen | Kwa Mathe',
      },
      {
        path: 'menu',
        canActivate: [roleGuard(['owner', 'waiter', 'chef'])],
        loadComponent: () =>
          import('./pages/menu/menu.component').then((m) => m.MenuComponent),
        title: 'Menu | Kwa Mathe',
      },
      {
        path: 'payments',
        canActivate: [roleGuard(['owner', 'waiter'])],
        loadComponent: () =>
          import('./pages/payments/payments.component').then(
            (m) => m.PaymentsComponent
          ),
        title: 'Payments | Kwa Mathe',
      },
      {
        path: 'feedback',
        canActivate: [roleGuard(['owner'])],
        loadComponent: () =>
          import('./pages/feedback/feedback.component').then(
            (m) => m.FeedbackComponent
          ),
        title: 'Feedback | Kwa Mathe',
      },
      {
        path: 'settings',
        canActivate: [roleGuard(['owner'])],
        loadComponent: () =>
          import('./pages/settings/settings.component').then(
            (m) => m.SettingsComponent
          ),
        title: 'Settings | Kwa Mathe',
      },
    ],
  },
  {
    path: 'menu/print',
    loadComponent: () =>
      import('./pages/menu/menu-print.component').then(
        (m) => m.MenuPrintComponent
      ),
    title: 'Menu | Kwa Mathe',
  },
  { path: '**', redirectTo: '' },
];
