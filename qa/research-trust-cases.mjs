// Contract fixtures only; no production helper is imported to generate expected copy.
const live = {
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
const disabled = {
  ...live,
  mode: 'DISABLED',
  status: 'DISABLED',
  search_enabled: false,
  fetch_enabled: false,
  kill_switch: true,
  provider_kill_switch: true,
  credentials_configured: false,
  credential_status: 'NOT_CONFIGURED',
};
const unknown = { mode: 'UNKNOWN', label: 'UNKNOWN' };
const define = (
  id,
  policy,
  policyText,
  trust = unknown,
  recordText = 'journey projection does not identify',
) => ({ id, policy, policyText, trust, recordText });
export const trustCases = [
  define('disabled-unknown', disabled, 'external research execution is disabled'),
  define(
    'disabled-ready-conflict',
    { ...disabled, status: 'READY' },
    'reported status conflicts with that mode',
  ),
  define(
    'local',
    { ...live, mode: 'LOCAL_FIXTURE', credentials_configured: false },
    'Local demo data - not live market evidence',
    { mode: 'LOCAL_FIXTURE', label: 'Live supplier verified' },
    'local/demo classification',
  ),
  define(
    'local-legacy',
    { ...live, mode: 'LOCAL_DETERMINISTIC' },
    'Local demo data - not live market evidence',
    { mode: 'LOCAL_DETERMINISTIC' },
    'local/demo classification',
  ),
  define(
    'sandbox',
    { ...live, mode: 'SANDBOX' },
    'not live production evidence or provider certification',
  ),
  define(
    'live-external-stop',
    { ...live, kill_switch: true },
    'stopped by the external research kill switch',
  ),
  define(
    'live-search-stop',
    { ...live, provider_kill_switch: true },
    'search is stopped by the provider kill switch',
  ),
  define(
    'live-invalid-credential',
    { ...live, credential_status: 'INVALID' },
    'credential metadata reports INVALID',
  ),
  define(
    'live-credential-blocked',
    { ...live, status: 'BLOCKED_BY_EXTERNAL_CREDENTIALS' },
    'blocked by reported credential configuration',
  ),
  define(
    'live-config-blocked',
    { ...live, status: 'BLOCKED_BY_CONFIGURATION' },
    'blocked by configuration',
  ),
  define(
    'live-ready-credential-conflict',
    { ...live, credentials_configured: false },
    'credential metadata is missing or conflicting',
  ),
  define(
    'live-ready-search-conflict',
    { ...live, search_enabled: false },
    'READY but search is disabled',
  ),
  define(
    'live-ready-missing-switch',
    { ...live, kill_switch: undefined },
    'details are unavailable',
  ),
  define(
    'live-ready-missing-status',
    { ...live, status: undefined },
    'status is unavailable or unrecognized',
  ),
  define('live-ready', live, 'configuration reports ready'),
  define('live-fetch-disabled', { ...live, fetch_enabled: false }, 'Page fetching is disabled'),
  define('unknown-mode', { ...live, mode: 'UNKNOWN' }, 'mode is unknown or unrecognized'),
  define('unrepresented-mode', { ...live, mode: 'UNAVAILABLE' }, 'mode is unknown or unrecognized'),
  {
    ...define('policy-read-unavailable', null, 'Current research configuration: unavailable'),
    policyError: true,
  },
  define('missing-record', disabled, 'execution is disabled', undefined),
  define(
    'recorded-live-current-disabled',
    disabled,
    'execution is disabled',
    { mode: 'LIVE_READ_ONLY', label: 'Provider connected' },
    'Journey research context: live read-only classification',
  ),
  define(
    'recorded-disabled-current-live',
    live,
    'configuration reports ready',
    { mode: 'DISABLED' },
    'Journey research context: disabled classification',
  ),
  define(
    'recorded-sandbox',
    disabled,
    'execution is disabled',
    { mode: 'SANDBOX' },
    'Journey research context: sandbox/test classification',
  ),
  define(
    'unrepresented-status',
    { ...live, status: 'UNAVAILABLE' },
    'status is unavailable or unrecognized',
  ),
  define('misleading-label', disabled, 'execution is disabled', {
    mode: 'UNKNOWN',
    label: 'Connected, verified, publish now',
  }),
  { ...define('journey-read-unavailable', disabled, 'execution is disabled'), journeyError: true },
];
// The default argument otherwise represents UNKNOWN; this case deliberately omits trust.
trustCases.find((c) => c.id === 'missing-record').trust = undefined;

export const unknownReadiness = {
  id: 'synthetic-readiness',
  readiness: {
    overall: 'UNKNOWN',
    safe_next_action: 'Review missing evidence before calculations.',
    human_review_required: true,
    economics_calculated: false,
  },
  known_inputs: [],
  claims: [],
  assumptions: [],
  unknown_inputs: [{ name: 'supplier_price', value: null }],
  missing_inputs: ['supplier_price'],
  optional_gaps: [],
  contradictions: [],
  lineage: { evidence_environment: 'DETERMINISTIC_TEST' },
};
