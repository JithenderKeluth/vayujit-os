import type { CommerceJourney } from '../commerce-journey.types';
import type { ExternalResearchPolicy } from '../intelligence/intelligence.service';

const normalize = (value: unknown): string =>
  typeof value === 'string' ? value.trim().toUpperCase() : '';

// Presentation only. These strings never determine eligibility or execution permission.
export function journeyResearchContextCopy(
  trust: Partial<NonNullable<CommerceJourney['trust']>> | null | undefined,
): string {
  const mode = normalize(trust?.mode);
  if (mode === 'LOCAL_FIXTURE' || mode === 'LOCAL_DETERMINISTIC') {
    return 'Journey research context: local/demo classification, not proof of live market evidence, an executed run or the current execution configuration.';
  }
  if (mode === 'LIVE_READ_ONLY') {
    return 'Journey research context: live read-only classification. Review the actual results, sources and freshness; this does not identify when research ran or prove a current provider connection or completed research.';
  }
  if (mode === 'DISABLED') {
    return 'Journey research context: disabled classification. This does not establish current execution settings or whether saved evidence is available.';
  }
  if (mode === 'SANDBOX') {
    return 'Journey research context: sandbox/test classification, not live production evidence or provider certification. Current execution settings are separate.';
  }
  return 'Journey research context: the journey projection does not identify the research mode. This does not establish whether saved evidence is available or verified.';
}

export function researchConfigurationCopy(
  policy: Partial<ExternalResearchPolicy> | null | undefined,
): string {
  const prefix = 'Current research configuration: ';
  if (!policy) {
    return (
      prefix +
      'unavailable. No provider connection, evidence availability or execution result is inferred.'
    );
  }
  const mode = normalize(policy.mode),
    status = normalize(policy.status);
  if (mode === 'DISABLED') {
    return (
      prefix +
      'external research execution is disabled. ' +
      (status && status !== 'DISABLED'
        ? 'The reported status conflicts with that mode; review configuration. '
        : '') +
      'Saved evidence, if any, still needs source and freshness review.'
    );
  }
  if (mode === 'LOCAL_FIXTURE' || mode === 'LOCAL_DETERMINISTIC') {
    return (
      prefix +
      'Local demo data - not live market evidence. This mode does not establish provider connectivity or a completed research run.'
    );
  }
  if (mode === 'SANDBOX') {
    return (
      prefix +
      'sandbox/test research is configured, not live production evidence or provider certification. This is not a connection test or an execution result.'
    );
  }
  if (mode !== 'LIVE_READ_ONLY') {
    return (
      prefix +
      'the mode is unknown or unrecognized. Review configuration; no provider connection or execution is established.'
    );
  }
  if (policy.kill_switch === true) {
    return (
      prefix +
      'live read-only research is stopped by the external research kill switch. Saved evidence, if any, is not erased or verified by this stop.'
    );
  }
  if (policy.provider_kill_switch === true) {
    return (
      prefix +
      'live read-only search is stopped by the provider kill switch. Page fetching has separate configuration and source-approval checks.'
    );
  }
  if (normalize(policy.credential_status) === 'INVALID') {
    return (
      prefix +
      'credential metadata reports INVALID. Review credentials; provider connection and successful research are not established.'
    );
  }
  if (status === 'BLOCKED_BY_EXTERNAL_CREDENTIALS') {
    return (
      prefix +
      'live read-only research is blocked by reported credential configuration. Credential presence alone would not prove connection or verified evidence.'
    );
  }
  if (status === 'BLOCKED_BY_CONFIGURATION') {
    return (
      prefix +
      'live read-only research is blocked by configuration. Saved evidence, if any, still needs review.'
    );
  }
  if (status !== 'READY') {
    return (
      prefix +
      'live read-only mode is configured, but its current configuration status is unavailable or unrecognized. No provider connection or execution result is inferred.'
    );
  }
  if (
    policy.credentials_configured === false ||
    normalize(policy.credential_status) === 'NOT_CONFIGURED'
  ) {
    return (
      prefix +
      'live read-only configuration reports READY but credential metadata is missing or conflicting. Review configuration; no connection or execution is established.'
    );
  }
  if (policy.search_enabled === false) {
    return (
      prefix +
      'live read-only configuration reports READY but search is disabled. Review the conflicting configuration; fetching has separate controls.'
    );
  }
  if (
    [
      policy.kill_switch,
      policy.provider_kill_switch,
      policy.search_enabled,
      policy.fetch_enabled,
      policy.credentials_configured,
    ].some((value) => typeof value !== 'boolean')
  ) {
    return (
      prefix +
      'live read-only mode is configured, but safety-switch, credential or enabled-state details are unavailable. Do not infer execution availability or provider connectivity.'
    );
  }
  return (
    prefix +
    'live read-only configuration reports ready. ' +
    (policy.fetch_enabled
      ? 'Page fetching still requires source approval. '
      : 'Page fetching is disabled. ') +
    'Provider connectivity, verified evidence and completed research are not established here.'
  );
}
