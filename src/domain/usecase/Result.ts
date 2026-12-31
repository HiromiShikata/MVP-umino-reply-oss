export type UseCaseError =
  | { readonly code: 'invalid_credentials' }
  | { readonly code: 'tenant_suspended' }
  | { readonly code: 'not_found' }
  | { readonly code: 'too_many_requests' }
  | { readonly code: 'forbidden' }
  | { readonly code: 'conflict'; readonly message: string }
  | { readonly code: 'invalid_input'; readonly message: string }
  | { readonly code: 'rate_limited' }
  | { readonly code: 'invitation_unavailable' }
  | { readonly code: 'mail_failed'; readonly message?: string };

export type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: UseCaseError };

export const success = <T>(value: T): Result<T> => ({ ok: true, value });
export const failure = <T = never>(error: UseCaseError): Result<T> => ({ ok: false, error });
