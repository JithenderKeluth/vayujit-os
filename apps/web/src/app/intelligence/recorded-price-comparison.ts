/** Read-only server projection; no quote arithmetic or supplier selection in the client. */
export interface RecordedPriceComparison {
  version: 'recorded-unit-price-identity-v1';
  status: 'COMPARABLE_RECORDED_PRICE' | 'BLOCKED';
  ranking_eligible: boolean;
  requested_unit?: string | null;
  ranking: Array<{ quote_id: string; rank: number }>;
  reasons: string[];
  human_limit: string;
  rows: Array<{
    quote_id: string;
    eligible: boolean;
    current: boolean;
    reasons: string[];
    normalized: {
      unit_price: string;
      requested_quantity_total: string;
      quantity_unit: string;
      currency: string;
      calculation_version: string;
      freight: string;
      incoterm: string;
      delivery_basis: string;
      lead_time_days: number;
      conversion_basis: string;
      conversion_factor: '1';
    } | null;
  }>;
}
const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((s) => typeof s === 'string');
export function recordedPriceComparison(
  value: unknown,
  ids: string[],
): RecordedPriceComparison | null {
  if (
    !rec(value) ||
    value['version'] !== 'recorded-unit-price-identity-v1' ||
    value['scope'] !== 'RECORDED_MERCHANDISE_UNIT_PRICE_ONLY_NOT_LANDED_OR_BEST_SUPPLIER' ||
    typeof value['ranking_eligible'] !== 'boolean' ||
    !strings(value['reasons']) ||
    typeof value['human_limit'] !== 'string' ||
    !Array.isArray(value['rows']) ||
    !Array.isArray(value['ranking']) ||
    value['rows'].length !== ids.length
  )
    return null;
  const seen = new Set<string>();
  for (const row of value['rows'] as unknown[]) {
    if (
      !rec(row) ||
      typeof row['quote_id'] !== 'string' ||
      !ids.includes(row['quote_id']) ||
      seen.has(row['quote_id']) ||
      typeof row['eligible'] !== 'boolean' ||
      typeof row['current'] !== 'boolean' ||
      !strings(row['reasons'])
    )
      return null;
    seen.add(row['quote_id']);
    const n = row['normalized'];
    if (row['eligible']) {
      if (
        row['reasons'].length ||
        !row['current'] ||
        !rec(n) ||
        n['conversion_factor'] !== '1' ||
        n['conversion_basis'] !== 'EXPLICIT_IDENTICAL_UNIT_PACK_ONE' ||
        n['calculation_version'] !== value['version'] ||
        !['PIECE', 'KG', 'LITRE', 'METRE'].includes(String(n['quantity_unit'])) ||
        !['INCLUDED', 'EXCLUDED'].includes(String(n['freight'])) ||
        !['unit_price', 'requested_quantity_total'].every(
          (k) => typeof n[k] === 'string' && /^\d+(\.\d+)?$/.test(n[k]),
        ) ||
        !['currency', 'delivery_basis', 'incoterm'].every(
          (k) => typeof n[k] === 'string' && n[k].length > 0,
        ) ||
        !Number.isInteger(n['lead_time_days']) ||
        Number(n['lead_time_days']) < 0
      )
        return null;
    } else if (n !== null || !row['reasons'].length) return null;
  }
  if (value['ranking_eligible']) {
    if (
      value['status'] !== 'COMPARABLE_RECORDED_PRICE' ||
      value['reasons'].length ||
      value['ranking'].length < 2
    )
      return null;
    const current = value['rows'].filter((r: unknown) => rec(r) && r['current']);
    if (
      current.some((r: unknown) => !rec(r) || !r['eligible']) ||
      current.length !== value['ranking'].length
    )
      return null;
    const ranked = new Set<string>();
    for (const rank of value['ranking'] as unknown[]) {
      if (
        !rec(rank) ||
        typeof rank['quote_id'] !== 'string' ||
        ranked.has(rank['quote_id']) ||
        !current.some((r: unknown) => rec(r) && r['quote_id'] === rank['quote_id']) ||
        !Number.isInteger(rank['rank']) ||
        Number(rank['rank']) < 1
      )
        return null;
      ranked.add(rank['quote_id']);
    }
  } else if (value['status'] !== 'BLOCKED' || value['ranking'].length || !value['reasons'].length)
    return null;
  return value as unknown as RecordedPriceComparison;
}
