import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CommerceJourneyService } from './commerce-journey.service';
import { environment } from '../environments/environment';
import { expect } from 'vitest';

describe('CommerceJourneyService scoped read', () => {
  let service: CommerceJourneyService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), CommerceJourneyService],
    });
    service = TestBed.inject(CommerceJourneyService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses the existing exact GET endpoint without a write or active lookup', async () => {
    const id = '20000000-0000-4000-8000-000000000001',
      value = { id, goal_id: id };
    const read = service.get(id);
    const req = http.expectOne(`${environment.apiUrl}/commerce-journeys/${id}`);
    expect(req.request.method).toBe('GET');
    req.flush({ journey: value });
    expect(await read).toEqual(value);
  });
  it('propagates owner-scoped missing/denied reads without an active fallback', async () => {
    const read = service.get('missing');
    const rejected = expect(read).rejects.toMatchObject({ status: 404 });
    http
      .expectOne(`${environment.apiUrl}/commerce-journeys/missing`)
      .flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
    await rejected;
  });
});
