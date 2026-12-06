import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { AuthPageComponent } from './auth-page.component';
import { AuthService } from './auth.service';

describe('Auth-local boundary correction preserves authentication', () => {
  let view: ReturnType<typeof TestBed.createComponent<AuthPageComponent>>;
  let auth: AuthService;
  let http: HttpTestingController;
  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AuthPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                returnUrl: '/intelligence/business-agent?goal_id=older-goal',
              }),
            },
          },
        },
      ],
    }).compileComponents();
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    view = TestBed.createComponent(AuthPageComponent);
    view.detectChanges();
  });
  afterEach(() => http.verify());
  it('uses the existing muted token only for auth input boundaries; preserves focus token', () => {
    const root = view.nativeElement as HTMLElement;
    for (const input of root.querySelectorAll('input'))
      expect(getComputedStyle(input).borderColor).toBe('var(--vj-color-muted)');
    expect(
      getComputedStyle(root.querySelector('.auth')!).getPropertyValue('--vj-focus').trim(),
    ).toBe('var(--vj-color-brand-strong)');
    expect(document.documentElement.style.getPropertyValue('--vj-color-border-strong')).toBe('');
  });
  it('empty and invalid fields never call the authentication API', async () => {
    const submit = (view.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[type=submit]',
    )!;
    expect(submit.disabled).toBe(true);
    await view.componentInstance.submit();
    view.componentInstance.form.patchValue({ email: 'invalid', password: 'short' });
    view.detectChanges();
    expect(submit.disabled).toBe(true);
    await view.componentInstance.submit();
    http.expectNone('http://127.0.0.1:8000/api/v1/auth/login');
    expect(auth.user()).toBeNull();
  });
  it('the shared owner-setup route retains all four local boundaries and empty-submit protection', async () => {
    const oldPath = location.pathname + location.search;
    history.replaceState(null, '', '/setup');
    try {
      const setupView = TestBed.createComponent(AuthPageComponent);
      setupView.detectChanges();
      const inputs = (setupView.nativeElement as HTMLElement).querySelectorAll('input');
      expect(inputs.length).toBe(4);
      for (const input of inputs)
        expect(getComputedStyle(input).borderColor).toBe('var(--vj-color-muted)');
      await setupView.componentInstance.submit();
      http.expectNone('http://127.0.0.1:8000/api/v1/auth/setup-owner');
      expect(auth.user()).toBeNull();
    } finally {
      history.replaceState(null, '', oldPath);
    }
  });
  it('password visibility retains native input type and accessible pressed state', () => {
    const root = view.nativeElement as HTMLElement,
      toggle = root.querySelector<HTMLButtonElement>('.password-toggle')!,
      password = root.querySelector<HTMLInputElement>('#password')!;
    expect(password.type).toBe('password');
    toggle.click();
    view.detectChanges();
    expect(password.type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    toggle.click();
    view.detectChanges();
    expect(password.type).toBe('password');
  });
  for (const status of [401, 503, 0]) {
    it(`rejected/unavailable login ${status} retains safe error and no authenticated owner`, async () => {
      view.componentInstance.form.patchValue({
        email: 'qa@example.test',
        password: 'SyntheticOnly!',
      });
      const pending = view.componentInstance.submit();
      const r = http.expectOne('http://127.0.0.1:8000/api/v1/auth/login');
      expect(r.request.withCredentials).toBe(true);
      if (status)
        r.flush(
          { detail: 'Synthetic authentication rejected.' },
          { status, statusText: 'Rejected' },
        );
      else r.error(new ProgressEvent('error'));
      await pending;
      view.detectChanges();
      expect(auth.user()).toBeNull();
      expect(auth.error()).not.toBeNull();
      expect((view.nativeElement as HTMLElement).querySelector('[role=alert]')).not.toBeNull();
      expect(view.componentInstance.busy()).toBe(false);
    });
  }
  it('a delayed login admits one request and keeps the exact permitted return context', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    view.componentInstance.form.patchValue({
      email: 'qa@example.test',
      password: 'SyntheticOnly!',
    });
    const pending = view.componentInstance.submit();
    await view.componentInstance.submit();
    view.detectChanges();
    expect(
      (view.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type=submit]')!
        .disabled,
    ).toBe(true);
    const r = http.expectOne('http://127.0.0.1:8000/api/v1/auth/login');
    expect(auth.user()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    r.flush({
      id: 'qa-owner',
      fullName: 'Synthetic Owner',
      email: 'qa@example.test',
      role: 'owner',
    });
    await pending;
    expect(navigate).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('/intelligence/business-agent?goal_id=older-goal', {
      replaceUrl: true,
    });
    expect(view.componentInstance.busy()).toBe(false);
  });
});
