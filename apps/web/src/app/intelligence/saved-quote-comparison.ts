import { legacyQuoteComparison, LegacyQuoteComparison } from './legacy-quote-comparison';
export interface SavedQuoteComparison {
  id: string;
  owner_id: string;
  product_id: string;
  rfq_id: string;
  version: number;
  evaluated_at: string;
  created_at: string;
  recompute_of: string | null;
  freshness: { status: 'CURRENT' | 'STALE' | 'UNKNOWN'; reasons: string[] };
  payload: {
    schema_version: string;
    product_id: string;
    owner_id: string;
    rfq: { id: string; version: number; requirement_id: string; requirement_version: number };
    projection: LegacyQuoteComparison;
    snapshot_integrity: string;
  };
}
const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
export function savedQuoteComparison(
  value: unknown,
  productId: string,
  rfqId: string,
): SavedQuoteComparison | null {
  if (
    !rec(value) ||
    !['id', 'owner_id', 'product_id', 'rfq_id', 'evaluated_at', 'created_at'].every(
      (k) => typeof value[k] === 'string' && String(value[k]).length > 0,
    ) ||
    (productId && value['product_id'] !== productId) ||
    (rfqId && value['rfq_id'] !== rfqId) ||
    !Number.isInteger(value['version']) ||
    Number(value['version']) < 1 ||
    !Number.isFinite(Date.parse(String(value['evaluated_at']))) ||
    !(value['recompute_of'] === null || typeof value['recompute_of'] === 'string') ||
    !rec(value['freshness']) ||
    !['CURRENT', 'STALE', 'UNKNOWN'].includes(String(value['freshness']['status'])) ||
    !Array.isArray(value['freshness']['reasons']) ||
    !value['freshness']['reasons'].every((s) => typeof s === 'string') ||
    !rec(value['payload'])
  )
    return null;
  const p = value['payload'];
  if (
    p['schema_version'] !== 'saved-recorded-comparison-v1' ||
    p['owner_id'] !== value['owner_id'] ||
    p['product_id'] !== value['product_id'] ||
    !rec(p['rfq']) ||
    p['rfq']['id'] !== value['rfq_id'] ||
    !Number.isInteger(p['rfq']['version']) ||
    typeof p['snapshot_integrity'] !== 'string' ||
    !/^[a-f0-9]{64}$/.test(p['snapshot_integrity']) ||
    !legacyQuoteComparison(p['projection'], String(value['rfq_id']))
  )
    return null;
  return value as unknown as SavedQuoteComparison;
}
