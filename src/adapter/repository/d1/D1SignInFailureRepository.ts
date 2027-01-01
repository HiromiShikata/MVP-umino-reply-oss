import type { SignInFailure } from '../../../domain/entity/sign-in-failure/SignInFailure';
import type { SignInFailureRepository } from '../../../domain/usecase/adapter-interface/repository/SignInFailureRepository';
import type { SqlClient } from '../SqlClient';

interface SignInFailureRow {
  id: string;
  email: string;
  client_address: string;
  occurred_at: string;
}

export const d1SignInFailureRepository = (sql: SqlClient): SignInFailureRepository => ({
  async insert(failure: SignInFailure) {
    await sql.run('INSERT INTO sign_in_failures (id, email, client_address, occurred_at) VALUES (?, ?, ?, ?)', [
      failure.id,
      failure.email,
      failure.clientAddress,
      failure.occurredAt,
    ]);
  },
  async listByEmailSince(email, sinceIso) {
    const rows = await sql.all<SignInFailureRow>(
      'SELECT id, email, client_address, occurred_at FROM sign_in_failures WHERE email = ? AND occurred_at > ?',
      [email, sinceIso],
    );
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      clientAddress: row.client_address,
      occurredAt: row.occurred_at,
    }));
  },
  async deleteById(id) {
    await sql.run('DELETE FROM sign_in_failures WHERE id = ?', [id]);
  },
  async deleteByEmailAndClientAddress(email, clientAddress) {
    await sql.run('DELETE FROM sign_in_failures WHERE email = ? AND client_address = ?', [email, clientAddress]);
  },
  async deleteOccurredBefore(email, beforeIso) {
    await sql.run('DELETE FROM sign_in_failures WHERE email = ? AND occurred_at <= ?', [email, beforeIso]);
  },
});
