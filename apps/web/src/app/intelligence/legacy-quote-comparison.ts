/** Presentation contract only. Legacy quotes never establish a normalized ranking basis. */
import { recordedPriceComparison, RecordedPriceComparison } from './recorded-price-comparison';
export interface LegacyQuoteDimension {
  key: string;
  label: string;
  state: string;
  reason: string;
}
export interface LegacyQuoteRow {
  quote_id: string;
  quote_reference: string;
  supplier_id: string;
  version: number;
  eligibility: string;
  original: { unit_price: string | null; currency: string | null };
  dimensions: LegacyQuoteDimension[];
}
export interface LegacyQuoteComparison {
  comparison_version: 'legacy-quote-integrity-v1';
  rfq_id: string;
  comparable: false;
  ranking_eligible: false;
  status: string;
  reasons: string[];
  requested_quantity: { value: string | null; requirement_version: number };
  rows: LegacyQuoteRow[];
  recorded_price_comparison?: RecordedPriceComparison;
  evaluation_fingerprint?: string;
}
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
export const legacyQuoteDimensions = [
  'requested_quantity',
  'price_tier',
  'unit_pack',
  'currency_fx',
  'moq',
  'freight_delivery',
  'lead_time',
  'validity',
  'version',
] as const;
const dimensions = (value: unknown): value is LegacyQuoteDimension[] =>
  Array.isArray(value) &&
  value.length === legacyQuoteDimensions.length &&
  legacyQuoteDimensions.every(
    (key) => value.filter((d: unknown) => record(d) && d['key'] === key).length === 1,
  ) &&
  value.every(
    (d: unknown) =>
      record(d) && ['key', 'label', 'state', 'reason'].every((key) => typeof d[key] === 'string'),
  );
/** Never render an old currency-only success or a response for another pricing draft. */
export function legacyQuoteComparison(value: unknown, rfqId: string): LegacyQuoteComparison | null {
  if (
    !record(value) ||
    value['comparison_version'] !== 'legacy-quote-integrity-v1' ||
    value['rfq_id'] !== rfqId ||
    value['comparable'] !== false ||
    value['ranking_eligible'] !== false ||
    value['best_quote_id'] !== null ||
    !Array.isArray(value['ranking']) ||
    value['ranking'].length !== 0 ||
    !['NEEDS_EVIDENCE', 'NOT_DIRECTLY_COMPARABLE', 'NO_QUOTES', 'INSUFFICIENT_QUOTES'].includes(
      String(value['status']),
    ) ||
    !Array.isArray(value['reasons']) ||
    !value['reasons'].every((v) => typeof v === 'string') ||
    !record(value['requested_quantity']) ||
    !(
      value['requested_quantity']['value'] === null ||
      typeof value['requested_quantity']['value'] === 'string'
    ) ||
    !Number.isInteger(value['requested_quantity']['requirement_version']) ||
    !Array.isArray(value['rows'])
  )
    return null;
  if (
    value['evaluation_fingerprint'] !== undefined &&
    (typeof value['evaluation_fingerprint'] !== 'string' ||
      !/^[a-f0-9]{64}$/.test(value['evaluation_fingerprint']))
  )
    return null;
  if (
    !value['rows'].every(
      (row) =>
        record(row) &&
        typeof row['quote_id'] === 'string' &&
        typeof row['quote_reference'] === 'string' &&
        typeof row['supplier_id'] === 'string' &&
        Number.isInteger(row['version']) &&
        row['ranking_eligible'] === false &&
        record(row['normalized']) &&
        row['normalized']['status'] === 'NOT_PERFORMED' &&
        row['normalized']['unit_price'] === null &&
        ['INCOMPLETE', 'INCOMPATIBLE', 'EXPIRED', 'SUPERSEDED'].includes(
          String(row['eligibility']),
        ) &&
        record(row['original']) &&
        (row['original']['unit_price'] === null ||
          typeof row['original']['unit_price'] === 'string') &&
        (row['original']['currency'] === null || typeof row['original']['currency'] === 'string') &&
        dimensions(row['dimensions']),
    )
  )
    return null;
  if (
    value['recorded_price_comparison'] !== undefined &&
    !recordedPriceComparison(
      value['recorded_price_comparison'],
      value['rows'].map((r: Record<string, unknown>) => String(r['quote_id'])),
    )
  )
    return null;
  return value as unknown as LegacyQuoteComparison;
}
