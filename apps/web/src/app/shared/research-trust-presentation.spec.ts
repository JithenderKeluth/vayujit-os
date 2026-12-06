import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  journeyResearchContextCopy,
  researchConfigurationCopy,
} from './research-trust-presentation';
import type { ExternalResearchPolicy } from '../intelligence/intelligence.service';
import type { CommerceJourney } from '../commerce-journey.types';
import { CommerceJourneyContextComponent } from '../commerce-journey-context.component';

const live: ExternalResearchPolicy = {
  provider: 'brave',
  mode: 'LIVE_READ_ONLY',
  status: 'READY',
  search_enabled: true,
  fetch_enabled: true,
  kill_switch: false,
  provider_kill_switch: false,
  approved_domains_configured: true,
  credentials_configured: true,
  credential_status: 'CONFIGURED',
};
describe('Projected context is not current execution configuration', () => {
  for (const mode of ['LOCAL_FIXTURE', 'LOCAL_DETERMINISTIC'])
    it(`labels ${mode} synthetic without live verification`, () => {
      const value = journeyResearchContextCopy({ mode, label: 'Connected and verified' });
      expect(value).toContain('local/demo classification');
      expect(value).toContain(
        'not proof of live market evidence, an executed run or the current execution configuration',
      );
      expect(value).not.toContain('Connected and verified');
    });
  it('describes recorded live mode without claiming current execution or provider connection', () => {
    expect(journeyResearchContextCopy({ mode: 'LIVE_READ_ONLY' })).toContain(
      'does not identify when research ran or prove a current provider connection or completed research',
    );
  });
  it('describes recorded disabled mode without declaring saved evidence absent', () => {
    expect(journeyResearchContextCopy({ mode: 'DISABLED' })).toContain(
      'does not establish current execution settings or whether saved evidence is available',
    );
  });
  it('does not call a recorded sandbox provider-certified', () => {
    expect(journeyResearchContextCopy({ mode: 'SANDBOX' })).toContain(
      'not live production evidence or provider certification',
    );
  });
  for (const trust of [
    undefined,
    null,
    {},
    { mode: 'UNKNOWN', label: 'LIVE_READ_ONLY' },
    { mode: 'future-mode', label: 'Evidence verified' },
  ])
    it(`keeps unidentified context unknown: ${JSON.stringify(trust)}`, () => {
      const copy = journeyResearchContextCopy(trust);
      expect(copy).toContain('journey projection does not identify');
      expect(copy).toContain('whether saved evidence is available or verified');
      expect(copy).not.toContain('not recorded for this goal');
    });
});
describe('Current policy copy uses existing structured configuration, not a connection probe', () => {
  it('renders known disabled execution without losing unknown evidence', () => {
    const copy = researchConfigurationCopy({ ...live, mode: 'DISABLED', status: 'DISABLED' });
    expect(copy).toContain('external research execution is disabled');
    expect(copy).toContain('Saved evidence, if any');
    expect(copy).not.toContain('not recorded');
  });
  it('does not let READY override a contradictory disabled mode', () => {
    expect(researchConfigurationCopy({ ...live, mode: 'DISABLED' })).toContain(
      'reported status conflicts with that mode',
    );
  });
  for (const mode of ['LOCAL_FIXTURE', 'LOCAL_DETERMINISTIC'])
    it(`keeps ${mode} local without requiring real provider credentials`, () => {
      expect(researchConfigurationCopy({ ...live, mode, credentials_configured: false })).toContain(
        'Local demo data - not live market evidence',
      );
    });
  it('does not imply official sandbox certification', () => {
    expect(researchConfigurationCopy({ ...live, mode: 'SANDBOX' })).toContain(
      'not live production evidence or provider certification',
    );
  });
  it('external kill switch wins over otherwise READY configuration', () => {
    expect(researchConfigurationCopy({ ...live, kill_switch: true })).toContain(
      'stopped by the external research kill switch',
    );
  });
  it('search kill switch does not invent a page-fetch outage', () => {
    const copy = researchConfigurationCopy({ ...live, provider_kill_switch: true });
    expect(copy).toContain('search is stopped');
    expect(copy).toContain('Page fetching has separate');
  });
  it('invalid credential metadata does not become a successful connection', () => {
    expect(researchConfigurationCopy({ ...live, credential_status: 'INVALID' })).toContain(
      'credential metadata reports INVALID',
    );
  });
  it('reports credential-blocked status even if key-presence metadata is contradictory', () => {
    const copy = researchConfigurationCopy({ ...live, status: 'BLOCKED_BY_EXTERNAL_CREDENTIALS' });
    expect(copy).toContain('blocked by reported credential configuration');
    expect(copy).toContain('presence alone would not prove connection');
  });
  it('reports configuration-blocked separately from HUMAN review', () => {
    const copy = researchConfigurationCopy({ ...live, status: 'BLOCKED_BY_CONFIGURATION' });
    expect(copy).toContain('blocked by configuration');
    expect(copy).not.toContain('approval');
  });
  for (const fields of [
    { credentials_configured: false },
    { credential_status: 'NOT_CONFIGURED' as const },
  ])
    it(`READY does not upgrade inconsistent credential details ${JSON.stringify(fields)}`, () => {
      expect(researchConfigurationCopy({ ...live, ...fields })).toContain(
        'credential metadata is missing or conflicting',
      );
    });
  it('READY with search disabled is explicitly conflicting', () => {
    expect(researchConfigurationCopy({ ...live, search_enabled: false })).toContain(
      'READY but search is disabled',
    );
  });
  for (const field of [
    'kill_switch',
    'provider_kill_switch',
    'search_enabled',
    'fetch_enabled',
    'credentials_configured',
  ] as const)
    it(`missing ${field} is not false or ready`, () => {
      const value = { ...live, [field]: undefined };
      const copy = researchConfigurationCopy(value);
      expect(copy).toContain('details are unavailable');
      expect(copy).not.toContain('configuration reports ready.');
    });
  for (const status of [undefined, 'UNKNOWN', 'UNAVAILABLE', 'future-status'])
    it(`does not infer outage or success from unrepresented policy status ${status}`, () => {
      const copy = researchConfigurationCopy({ ...live, status });
      expect(copy).toContain('status is unavailable or unrecognized');
      expect(copy).not.toContain('provider is down');
    });
  it('READY is explicitly configuration-only and fetching retains source approval', () => {
    const copy = researchConfigurationCopy(live);
    expect(copy).toContain('configuration reports ready');
    expect(copy).toContain('Page fetching still requires source approval');
    expect(copy).toContain('completed research are not established here');
  });
  it('fetching disabled is not treated as all research disabled', () => {
    const copy = researchConfigurationCopy({ ...live, fetch_enabled: false });
    expect(copy).toContain('configuration reports ready');
    expect(copy).toContain('Page fetching is disabled');
  });
  for (const policy of [null, undefined])
    it(`failed policy read does not become empty evidence ${policy}`, () => {
      expect(researchConfigurationCopy(policy)).toContain(
        'No provider connection, evidence availability or execution result is inferred',
      );
    });
  for (const mode of [undefined, 'UNKNOWN', 'UNAVAILABLE', 'future-mode'])
    it(`unknown mode remains unknown ${mode}`, () => {
      expect(researchConfigurationCopy({ ...live, mode })).toContain(
        'mode is unknown or unrecognized',
      );
    });
  it('recorded live context coexists with currently disabled configuration', () => {
    const history = Object.freeze({ mode: 'LIVE_READ_ONLY', label: 'READY' }),
      policy = Object.freeze({ ...live, mode: 'DISABLED', status: 'DISABLED' });
    expect(journeyResearchContextCopy(history)).toContain(
      'Journey research context: live read-only classification',
    );
    expect(researchConfigurationCopy(policy)).toContain('execution is disabled');
    expect(history.mode).toBe('LIVE_READ_ONLY');
    expect(policy.mode).toBe('DISABLED');
  });
});
describe('Shared rendered context retains business state and identity', () => {
  it('shows missing trust without changing UNKNOWN readiness, confirmation, counts or links', async () => {
    await TestBed.configureTestingModule({
      imports: [CommerceJourneyContextComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(CommerceJourneyContextComponent),
      id = '20000000-0000-4000-8000-000000000001';
    const journey: CommerceJourney = {
      id,
      goal_id: id,
      status: 'NEEDS_REVIEW',
      stages: [],
      completed_stage_count: 0,
      total_stage_count: 8,
      counts: { opportunities: 0 },
      next_action: {
        code: 'REVIEW_PLAN',
        title: 'Review plan',
        detail: 'Review prerequisites',
        route: '/intelligence/business-agent',
        entity_id: id,
        human_controlled: true,
      },
      context: { confirmed: false, values: { currency: 'INR', supplier_price: null } },
      context_confirmation: { required: true, source: 'SYSTEM_DERIVED' },
      remaining_requirements: ['evidence'],
      human_controlled: true,
      commercial_readiness: {
        id: 'readiness',
        readiness: { overall: 'UNKNOWN', safe_next_action: 'Review evidence' },
        known_inputs: [],
        claims: [],
        assumptions: [],
        unknown_inputs: [{ name: 'price', value: null }],
        missing_inputs: ['price'],
        optional_gaps: [],
        contradictions: [],
        lineage: {},
      },
    };
    const before = JSON.stringify(journey);
    fixture.componentInstance.journey.set(journey);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.journey-trust')?.textContent).toContain(
      'projection does not identify',
    );
    expect(el.textContent).toContain('Commercial evidence readiness: UNKNOWN');
    expect(el.textContent).toContain('Confirm goal context');
    expect(el.querySelector('app-commerce-next-action a')?.getAttribute('href')).toContain(
      'goal_id=' + id,
    );
    expect(JSON.stringify(journey)).toBe(before);
  });
});
