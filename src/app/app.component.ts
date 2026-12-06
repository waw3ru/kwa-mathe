import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'mathe-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside class="side">
        <div class="brand">
          <div class="brand-mark">KM</div>
          <div>
            <div class="brand-name">Kwa Mathe</div>
            <div class="brand-sub">Order Management</div>
          </div>
        </div>
        <nav class="nav">
          <a routerLink="/dashboard" routerLinkActive="active">Dashboard</a>
          <a routerLink="/orders" routerLinkActive="active">Orders</a>
          <a routerLink="/kitchen" routerLinkActive="active">Kitchen</a>
          <a routerLink="/menu" routerLinkActive="active">Menu</a>
          <a routerLink="/payments" routerLinkActive="active">Payments</a>
          <a routerLink="/feedback" routerLinkActive="active">Feedback</a>
        </nav>
        <div class="side-foot">
          <span class="pill">TinyBase local store</span>
        </div>
      </aside>
      <main class="main">
        <router-outlet />
      </main>
    </div>
  `,
  styles: [
    `
      .shell { display: flex; min-height: 100vh; background: #f6f7f2; color: #1f2a1f; font-family: "DM Sans", "Segoe UI", sans-serif; }
      .side { width: 240px; background: #18321f; color: #eef5ea; padding: 24px 16px; display: flex; flex-direction: column; gap: 24px; position: sticky; top: 0; height: 100vh; }
      .brand { display: flex; gap: 12px; align-items: center; padding: 4px 8px; }
      .brand-mark { width: 42px; height: 42px; border-radius: 12px; background: #d4a24a; color: #18321f; display: grid; place-items: center; font-weight: 800; letter-spacing: 0.5px; }
      .brand-name { font-size: 20px; font-weight: 700; line-height: 1.1; }
      .brand-sub { font-size: 12px; color: #b9ccb8; margin-top: 2px; }
      .nav { display: flex; flex-direction: column; gap: 6px; }
      .nav a { color: #dbe7d8; text-decoration: none; padding: 10px 12px; border-radius: 10px; font-size: 14px; display: block; }
      .nav a:hover { background: rgba(255,255,255,0.08); color: #fff; }
      .nav a.active { background: #d4a24a; color: #18321f; font-weight: 700; }
      .side-foot { margin-top: auto; padding: 8px; }
      .pill { font-size: 11px; background: rgba(255,255,255,0.1); color: #cfe0cd; padding: 6px 10px; border-radius: 999px; }
      .main { flex: 1; padding: 28px; min-width: 0; }
      @media (max-width: 900px) {
        .shell { flex-direction: column; }
        .side { width: auto; height: auto; position: static; padding: 16px; }
        .nav { flex-direction: row; flex-wrap: wrap; }
        .main { padding: 16px; }
      }
    `,
  ],
})
export class AppComponent {}
