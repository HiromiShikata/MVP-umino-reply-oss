import type { SignInFailure } from '../entity/sign-in-failure/SignInFailure';

export const SIGN_IN_FAILURE_WINDOW_MINUTES = 15;
export const SIGN_IN_FAILURE_LIMIT_PER_CLIENT_ADDRESS = 5;
export const SIGN_IN_FAILURE_LIMIT_PER_EMAIL = 30;

export const signInFailureWindowStart = (nowIso: string): string =>
  new Date(Date.parse(nowIso) - SIGN_IN_FAILURE_WINDOW_MINUTES * 60 * 1000).toISOString();

export const isSignInThrottled = (recentFailures: readonly SignInFailure[], clientAddress: string): boolean =>
  recentFailures.length >= SIGN_IN_FAILURE_LIMIT_PER_EMAIL ||
  recentFailures.filter((failure) => failure.clientAddress === clientAddress).length >=
    SIGN_IN_FAILURE_LIMIT_PER_CLIENT_ADDRESS;
