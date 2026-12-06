import {
  ChangeDetectionStrategy,
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from './auth/auth.service';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { BrandService } from './brands/brand.service';
import { OperationsService } from './operations/operations.service';
import { BreadcrumbService } from './shared/breadcrumb.service';
import { BreadcrumbsComponent } from './shared/breadcrumbs.component';
import { SellerNavigationComponent } from './shared/seller-navigation.component';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, BreadcrumbsComponent, SellerNavigationComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly brands = inject(BrandService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly operations = inject(OperationsService);
  readonly breadcrumbs = inject(BreadcrumbService);
  readonly maintenance = signal(false);
  readonly loggingOut = signal(false);
  constructor() {
    this.router.events.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;
      const menu = document.querySelector<HTMLDetailsElement>('details.mobile-menu');
      if (menu?.open) {
        menu.open = false;
        document.getElementById('main-content')?.focus();
      }
    });
    effect(() => {
      if (this.auth.user()) {
        void this.restoreBrandContext();
        void this.loadMaintenance();
      } else this.brands.activeBrand.set(null);
    });
  }
  private async loadMaintenance(): Promise<void> {
    try {
      this.maintenance.set((await this.operations.maintenance()).enabled);
    } catch {
      this.maintenance.set(false);
    }
  }
  async logout(): Promise<void> {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.auth.error.set(null);
    try {
      await this.auth.logout();
    } catch {
      // AuthService clears local state even on failure; server revocation is unconfirmed.
      this.auth.error.set(
        'Local sign-in was cleared, but server logout could not be confirmed. Check the local API connection before signing in again.',
      );
    }
    try {
      if (await this.router.navigateByUrl('/login')) {
        afterNextRender(() => document.getElementById('email')?.focus(), {
          injector: this.injector,
        });
      }
    } finally {
      this.loggingOut.set(false);
    }
  }
  focusMainContent(event: MouseEvent): void {
    event.preventDefault();
    const target = document.getElementById('main-content');
    target?.focus({ preventScroll: false });
  }
  closeMobileMenu(event: Event, menu: HTMLDetailsElement): void {
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
  private async restoreBrandContext(): Promise<void> {
    try {
      const active = await this.brands.loadActive();
      if (active) return;
      const id = (await this.operations.settings()).preferences.default_brand_id;
      if (id) await this.brands.activate(id);
    } catch {
      // An unavailable preference must never prevent application startup.
    }
  }
}
