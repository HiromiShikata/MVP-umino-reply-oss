export interface GoogleIdTokenVerifier {
  verify(idToken: string): Promise<{ readonly email: string } | null>;
}
