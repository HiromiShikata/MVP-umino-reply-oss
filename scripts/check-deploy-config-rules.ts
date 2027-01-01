export type ResolvedDeployConfig = {
  vars?: Record<string, unknown>;
  send_email?: ReadonlyArray<{ name: string }>;
  durable_objects?: { bindings?: ReadonlyArray<{ name: string }> };
  r2_buckets?: ReadonlyArray<{ binding: string }>;
  d1_databases?: ReadonlyArray<{ binding: string; database_id?: string }>;
};

export const productionDeployErrors = (
  config: ResolvedDeployConfig,
  operatorErrorMailTo: string | undefined,
): string[] => {
  const errors: string[] = [];
  const vars = config.vars ?? {};
  const requiredVariable = (name: string): void => {
    const value = vars[name];
    if (typeof value !== 'string' || !value.trim()) {
      errors.push(`${name} must be set in the production environment.`);
    }
  };

  requiredVariable('PUBLIC_BASE_URL');
  const publicBaseUrl = vars.PUBLIC_BASE_URL;
  if (typeof publicBaseUrl === 'string' && publicBaseUrl.trim()) {
    try {
      if (new URL(publicBaseUrl.trim()).protocol !== 'https:') throw new Error();
    } catch {
      errors.push('PUBLIC_BASE_URL must be a valid HTTPS URL.');
    }
  }
  requiredVariable('MAIL_FROM');
  requiredVariable('INQUIRY_SERVICE_STATE');

  if (!config.send_email?.some(({ name }) => name === 'EMAIL')) {
    errors.push('send_email EMAIL binding must be configured.');
  }
  if (!config.durable_objects?.bindings?.some(({ name }) => name === 'INQUIRY_CALL_SESSION')) {
    errors.push('durable object binding INQUIRY_CALL_SESSION must be configured.');
  }
  if (!config.r2_buckets?.some(({ binding }) => binding === 'RECORDINGS')) {
    errors.push('r2 binding RECORDINGS must be configured.');
  }

  const databaseId = config.d1_databases?.find(({ binding }) => binding === 'DB')?.database_id?.trim();
  if (!databaseId || databaseId === '00000000-0000-0000-0000-000000000000') {
    errors.push('D1 DB binding must have a real database_id.');
  }

  if (!operatorErrorMailTo?.trim()) {
    errors.push('OPERATOR_ERROR_MAIL_TO must be set so that operator error mail has a recipient.');
  }
  return errors;
};
