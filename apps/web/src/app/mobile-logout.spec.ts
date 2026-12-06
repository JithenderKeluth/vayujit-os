import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { AppComponent } from './app.component';
import { AuthService } from './auth/auth.service';
import { authGuard, guestGuard } from './auth/auth.guards';
import { BrandService } from './brands/brand.service';
import { OperationsService } from './operations/operations.service';

@Component({ template: '<h1>Sign in</h1><input id="email" aria-label="Email" />' })
class LoginStub {}
@Component({ template: '<h1>Protected synthetic route</h1>' })
class ProtectedStub {}

describe('Shared desktop/mobile logout', () => {
  const owner = {
    id: 'qa-owner',
    fullName: 'Synthetic Owner',
    email: 'qa@example.test',
    role: 'owner' as const,
  };
  let auth: AuthService;
  let http: HttpTestingController;
  let router: Router;
  let fixture: ReturnType<typeof TestBed.createComponent<AppComponent>>;
  const activeBrand = signal<unknown>(null);
  beforeEach(async () => {
    TestBed.resetTestingModule();
    activeBrand.set(null);
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: LoginStub, canActivate: [guestGuard] },
          {
            path: 'intelligence/business-agent',
            component: ProtectedStub,
            canActivate: [authGuard],
          },
        ]),
        {
          provide: BrandService,
          useValue: { activeBrand, loadActive: () => Promise.resolve({ id: 'synthetic' }) },
        },
        {
          provide: OperationsService,
          useValue: { maintenance: () => Promise.resolve({ enabled: false }) },
        },
      ],
    }).compileComponents();
    auth = TestBed.inject(AuthService);
    auth.user.set(owner);
    auth.initialized.set(true);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await router.navigateByUrl('/intelligence/business-agent?goal_id=older-goal');
    await fixture.whenStable();
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  it('exposes named native buttons in the two existing responsive containers using the shared handler', () => {
    const buttons = fixture.nativeElement.querySelectorAll(
      'button.logout-button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(buttons.length).toBe(2);
    for (const b of buttons) {
      expect(b.textContent?.trim()).toBe('Log out');
      expect(b.type).toBe('button');
    }
    expect(
      fixture.nativeElement.querySelector('details.mobile-menu > button.logout-button'),
    ).not.toBeNull();
  });
  it('Escape closes the mobile disclosure and restores focus to its summary', () => {
    const menu = (fixture.nativeElement as HTMLElement).querySelector<HTMLDetailsElement>(
      'details.mobile-menu',
    )!;
    menu.open = true;
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    menu.querySelector('button')?.dispatchEvent(event);
    expect(menu.open).toBe(false);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(menu.querySelector('summary'));
  });
  it('navigation dismisses the mobile disclosure and restores focus to main content', () => {
    const menu = (fixture.nativeElement as HTMLElement).querySelector<HTMLDetailsElement>(
      'details.mobile-menu',
    )!;
    menu.open = true;
    (router.events as unknown as { next: (e: NavigationEnd) => void }).next(
      new NavigationEnd(10, '/x', '/x'),
    );
    expect(menu.open).toBe(false);
    expect(document.activeElement?.id).toBe('main-content');
  });
  it('success sends one credentialed POST, clears local owner/brand and focuses sign-in', async () => {
    auth.error.set('Old error');
    activeBrand.set({ id: 'synthetic' });
    const pending = fixture.componentInstance.logout();
    const r = http.expectOne('http://127.0.0.1:8000/api/v1/auth/logout');
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({});
    expect(r.request.withCredentials).toBe(true);
    r.flush(null, { status: 204, statusText: 'No Content' });
    await pending;
    await fixture.whenStable();
    fixture.detectChanges();
    expect(auth.user()).toBeNull();
    expect(activeBrand()).toBeNull();
    expect(auth.error()).toBeNull();
    expect(router.url).toBe('/login');
    expect(document.activeElement?.id).toBe('email');
    expect(fixture.nativeElement.querySelector('.app-shell')).toBeNull();
  });
  it('a delayed request blocks both buttons and duplicate handler submissions', async () => {
    const pending = fixture.componentInstance.logout();
    await fixture.componentInstance.logout();
    fixture.detectChanges();
    expect(fixture.componentInstance.loggingOut()).toBe(true);
    for (const b of fixture.nativeElement.querySelectorAll('button.logout-button'))
      expect(b.disabled).toBe(true);
    http.expectOne('http://127.0.0.1:8000/api/v1/auth/logout').flush(null);
    await pending;
    expect(fixture.componentInstance.loggingOut()).toBe(false);
  });
  for (const status of [500, 401, 0]) {
    it(`failure ${status} preserves local clear-on-failure and reports unconfirmed server logout at sign-in`, async () => {
      const pending = fixture.componentInstance.logout();
      const r = http.expectOne('http://127.0.0.1:8000/api/v1/auth/logout');
      if (status)
        r.flush({ detail: 'Do not render raw server output' }, { status, statusText: 'Failure' });
      else r.error(new ProgressEvent('error'));
      await pending;
      await fixture.whenStable();
      fixture.detectChanges();
      expect(auth.user()).toBeNull();
      expect(router.url).toBe('/login');
      expect(auth.error()).toContain('server logout could not be confirmed');
      expect(auth.error()).not.toContain('raw server output');
      expect(fixture.componentInstance.loggingOut()).toBe(false);
      expect(document.activeElement?.id).toBe('email');
    });
  }
  it('protected navigation after local logout requires sign-in and retains the exact return URL', async () => {
    const pending = fixture.componentInstance.logout();
    http.expectOne('http://127.0.0.1:8000/api/v1/auth/logout').flush(null);
    await pending;
    const target = '/intelligence/business-agent?goal_id=older-goal';
    await router.navigateByUrl(target);
    expect(router.url).toBe('/login?returnUrl=' + encodeURIComponent(target));
    const login = auth.login({ email: owner.email, password: 'SyntheticOnly!' });
    http.expectOne('http://127.0.0.1:8000/api/v1/auth/login').flush(owner);
    await login;
    await router.navigateByUrl(target);
    expect(router.url).toBe(target);
  });
});
