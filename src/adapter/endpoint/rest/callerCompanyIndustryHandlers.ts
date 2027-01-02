import { callerCompanyWriteSchema, industryWriteSchema } from '../../../contract/v1/schemas';
import { toE164PhoneNumber } from '../../../domain/entity/caller-company/PhoneNumberE164';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { parseJson } from './handlerSupport';

const audit = async (
  deps: HandlerDependencies,
  c: Parameters<NonNullable<HandlerMap[string]>>[0],
  action: string,
  type: string,
  id: string,
) => {
  const session = c.get('session');
  const previous = await deps.sql.first<{ occurred_at: string }>(
    'SELECT occurred_at FROM audit_logs WHERE tenant_id = ? ORDER BY occurred_at DESC, id DESC LIMIT 1',
    [c.req.param('tenantId') ?? null],
  );
  const base = Date.parse(deps.runtime.nowIso());
  const previousTime = previous === null ? base : Math.max(base, Date.parse(previous.occurred_at) + 1);
  await deps.sql.run(
    'INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      deps.runtime.newId(),
      c.req.param('tenantId') ?? null,
      session?.actor.userId ?? null,
      action,
      type,
      id,
      'success',
      new Date(previousTime).toISOString(),
    ],
  );
};

export const callerCompanyIndustryHandlers = (deps: HandlerDependencies): HandlerMap => {
  const tenant = (c: Parameters<NonNullable<HandlerMap[string]>>[0]) => c.req.param('tenantId') ?? '';
  const industry = async (c: Parameters<NonNullable<HandlerMap[string]>>[0]) => {
    const id = c.req.param('industryId') ?? '';
    return deps.sql.first<{ id: string; tenant_id: string; name: string }>(
      'SELECT id, tenant_id, name FROM industries WHERE id = ? AND tenant_id = ?',
      [id, tenant(c)],
    );
  };
  const company = async (c: Parameters<NonNullable<HandlerMap[string]>>[0]) => {
    const id = c.req.param('callerCompanyId') ?? '';
    return deps.sql.first<{
      id: string;
      tenant_id: string;
      name: string;
      industry_id: string | null;
      updated_at: string;
    }>('SELECT id, tenant_id, name, industry_id, updated_at FROM caller_companies WHERE id = ? AND tenant_id = ?', [
      id,
      tenant(c),
    ]);
  };
  const companySummary = async (row: { id: string; name: string; industry_id: string | null; updated_at: string }) => ({
    id: row.id,
    name: row.name,
    industryId: row.industry_id,
    updatedAt: row.updated_at,
    phoneNumbers: (
      await deps.sql.all<{ phone_number: string }>(
        'SELECT phone_number FROM caller_company_phone_numbers WHERE caller_company_id = ? ORDER BY phone_number',
        [row.id],
      )
    ).map((p) => p.phone_number),
  });
  return {
    'industry.list': async (c) =>
      c.json(
        {
          industries: await deps.sql.all('SELECT id, name FROM industries WHERE tenant_id = ? ORDER BY name, id', [
            tenant(c),
          ]),
        },
        200,
      ),
    'industry.create': async (c) => {
      const body = await parseJson(c, industryWriteSchema);
      if (!body.ok) return body.response;
      const exists = await deps.sql.first('SELECT id FROM industries WHERE tenant_id = ? AND name = ?', [
        tenant(c),
        body.value.name,
      ]);
      if (exists) return apiError(c, 'conflict');
      const id = deps.runtime.newId();
      await deps.sql.run('INSERT INTO industries (id, tenant_id, name) VALUES (?, ?, ?)', [
        id,
        tenant(c),
        body.value.name,
      ]);
      await audit(deps, c, 'industry.create', 'industry', id);
      return c.json({ id, name: body.value.name }, 201);
    },
    'industry.update': async (c) => {
      const body = await parseJson(c, industryWriteSchema);
      if (!body.ok) return body.response;
      const row = await industry(c);
      if (!row) return apiError(c, 'not_found');
      const exists = await deps.sql.first('SELECT id FROM industries WHERE tenant_id = ? AND name = ? AND id <> ?', [
        tenant(c),
        body.value.name,
        row.id,
      ]);
      if (exists) return apiError(c, 'conflict');
      await deps.sql.run('UPDATE industries SET name = ? WHERE id = ? AND tenant_id = ?', [
        body.value.name,
        row.id,
        tenant(c),
      ]);
      await audit(deps, c, 'industry.update', 'industry', row.id);
      return c.json({ id: row.id, name: body.value.name }, 200);
    },
    'industry.delete': async (c) => {
      const row = await industry(c);
      if (!row) return apiError(c, 'not_found');
      await deps.sql.run('DELETE FROM industries WHERE id = ? AND tenant_id = ?', [row.id, tenant(c)]);
      await audit(deps, c, 'industry.delete', 'industry', row.id);
      return new Response(null, { status: 204 });
    },
    'callerCompany.list': async (c) => {
      const rows = await deps.sql.all<{ id: string; name: string; industry_id: string | null; updated_at: string }>(
        'SELECT id, name, industry_id, updated_at FROM caller_companies WHERE tenant_id = ? ORDER BY name, id',
        [tenant(c)],
      );
      return c.json({ callerCompanies: await Promise.all(rows.map(companySummary)) }, 200);
    },
    'callerCompany.create': async (c) => {
      const body = await parseJson(c, callerCompanyWriteSchema);
      if (!body.ok) return body.response;
      if (
        body.value.industryId &&
        !(await deps.sql.first('SELECT id FROM industries WHERE id = ? AND tenant_id = ?', [
          body.value.industryId,
          tenant(c),
        ]))
      )
        return apiError(c, 'invalid_input');
      const phones = body.value.phoneNumbers.map(toE164PhoneNumber);
      if (phones.some((p) => p === null)) return apiError(c, 'invalid_input');
      const normalized = phones as string[];
      for (const phone of normalized)
        if (
          await deps.sql.first('SELECT id FROM caller_company_phone_numbers WHERE tenant_id = ? AND phone_number = ?', [
            tenant(c),
            phone,
          ])
        )
          return apiError(c, 'conflict');
      const id = deps.runtime.newId();
      const updatedAt = deps.runtime.nowIso();
      await deps.sql.run(
        'INSERT INTO caller_companies (id, tenant_id, name, industry_id, updated_at) VALUES (?, ?, ?, ?, ?)',
        [id, tenant(c), body.value.name, body.value.industryId, updatedAt],
      );
      for (const phone of normalized)
        await deps.sql.run(
          'INSERT INTO caller_company_phone_numbers (id, tenant_id, caller_company_id, phone_number) VALUES (?, ?, ?, ?)',
          [deps.runtime.newId(), tenant(c), id, phone],
        );
      await audit(deps, c, 'callerCompany.create', 'callerCompany', id);
      return c.json(
        await companySummary({ id, name: body.value.name, industry_id: body.value.industryId, updated_at: updatedAt }),
        201,
      );
    },
    'callerCompany.update': async (c) => {
      const body = await parseJson(c, callerCompanyWriteSchema);
      if (!body.ok) return body.response;
      const row = await company(c);
      if (!row) return apiError(c, 'not_found');
      if (
        body.value.industryId &&
        !(await deps.sql.first('SELECT id FROM industries WHERE id = ? AND tenant_id = ?', [
          body.value.industryId,
          tenant(c),
        ]))
      )
        return apiError(c, 'invalid_input');
      const phones = body.value.phoneNumbers.map(toE164PhoneNumber);
      if (phones.some((p) => p === null)) return apiError(c, 'invalid_input');
      const normalized = phones as string[];
      for (const phone of normalized)
        if (
          await deps.sql.first(
            'SELECT id FROM caller_company_phone_numbers WHERE tenant_id = ? AND phone_number = ? AND caller_company_id <> ?',
            [tenant(c), phone, row.id],
          )
        )
          return apiError(c, 'conflict');
      const updatedAt = deps.runtime.nowIso();
      await deps.sql.run(
        'UPDATE caller_companies SET name = ?, industry_id = ?, updated_at = ? WHERE id = ? AND tenant_id = ?',
        [body.value.name, body.value.industryId, updatedAt, row.id, tenant(c)],
      );
      await deps.sql.run('DELETE FROM caller_company_phone_numbers WHERE caller_company_id = ?', [row.id]);
      for (const phone of normalized)
        await deps.sql.run(
          'INSERT INTO caller_company_phone_numbers (id, tenant_id, caller_company_id, phone_number) VALUES (?, ?, ?, ?)',
          [deps.runtime.newId(), tenant(c), row.id, phone],
        );
      await audit(deps, c, 'callerCompany.update', 'callerCompany', row.id);
      return c.json(
        await companySummary({
          id: row.id,
          name: body.value.name,
          industry_id: body.value.industryId,
          updated_at: updatedAt,
        }),
        200,
      );
    },
    'callerCompany.delete': async (c) => {
      const row = await company(c);
      if (!row) return apiError(c, 'not_found');
      await deps.sql.run('DELETE FROM caller_companies WHERE id = ? AND tenant_id = ?', [row.id, tenant(c)]);
      await audit(deps, c, 'callerCompany.delete', 'callerCompany', row.id);
      return new Response(null, { status: 204 });
    },
  };
};
