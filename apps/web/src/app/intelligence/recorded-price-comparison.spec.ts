import { recordedPriceComparison } from './recorded-price-comparison';
const fixture = () => ({
  version: 'recorded-unit-price-identity-v1',
  status: 'COMPARABLE_RECORDED_PRICE',
  ranking_eligible: true,
  scope: 'RECORDED_MERCHANDISE_UNIT_PRICE_ONLY_NOT_LANDED_OR_BEST_SUPPLIER',
  reasons: [],
  human_limit: 'Advisory only, no HUMAN approval or landed cost',
  ranking: [
    { quote_id: 'q1', rank: 1 },
    { quote_id: 'q2', rank: 1 },
  ],
  rows: ['q1', 'q2'].map((quote_id) => ({
    quote_id,
    current: true,
    eligible: true,
    reasons: [],
    normalized: {
      unit_price: '10.1001',
      requested_quantity_total: '1010.01000000',
      currency: 'INR',
      quantity_unit: 'PIECE',
      calculation_version: 'recorded-unit-price-identity-v1',
      conversion_factor: '1',
      conversion_basis: 'EXPLICIT_IDENTICAL_UNIT_PACK_ONE',
      freight: 'EXCLUDED',
      incoterm: 'EXW',
      delivery_basis: 'Synthetic pickup A',
      lead_time_days: 5,
    },
  })),
});
describe('Recorded-price projection guard (not a calculator)', () => {
  it('keeps exact strings, tied ranks and the original server projection', () => {
    const v = fixture();
    const before = JSON.stringify(v);
    expect(recordedPriceComparison(v, ['q1', 'q2'])?.ranking).toEqual(v.ranking);
    expect(JSON.stringify(v)).toBe(before);
  });
  for (const kind of [
    'version',
    'scope',
    'conversion',
    'missing-price',
    'duplicate-rank',
    'wrong-quote',
    'ineligible-ranked',
    'missing-basis',
    'negative-price',
  ])
    it(`rejects ${kind} without manufacturing compatibility`, () => {
      const v = fixture();
      if (kind === 'version') v.version = 'old';
      if (kind === 'scope') v.scope = 'BEST_SUPPLIER';
      if (kind === 'conversion') v.rows[0].normalized.conversion_factor = '10';
      if (kind === 'missing-price') v.rows[0].normalized.unit_price = '';
      if (kind === 'duplicate-rank') v.ranking[1].quote_id = 'q1';
      if (kind === 'wrong-quote') v.rows[0].quote_id = 'another';
      if (kind === 'ineligible-ranked') v.rows[0].eligible = false;
      if (kind === 'missing-basis') v.rows[0].normalized.delivery_basis = '';
      if (kind === 'negative-price') v.rows[0].normalized.unit_price = '-1';
      expect(recordedPriceComparison(v, ['q1', 'q2'])).toBeNull();
    });
});
