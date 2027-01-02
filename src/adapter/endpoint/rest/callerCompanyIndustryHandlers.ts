import type { CallerCompanySummary, IndustrySummary } from '../../../contract/v1/dto';
import { callerCompanyWriteSchema, industryWriteSchema } from '../../../contract/v1/schemas';
import { callerCompanyCreate } from '../../../domain/usecase/caller-company/CallerCompanyCreate';
import { callerCompanyDelete } from '../../../domain/usecase/caller-company/CallerCompanyDelete';
import { callerCompanyList } from '../../../domain/usecase/caller-company/CallerCompanyList';
import { callerCompanyUpdate } from '../../../domain/usecase/caller-company/CallerCompanyUpdate';
import { industryCreate } from '../../../domain/usecase/industry/IndustryCreate';
import { industryDelete } from '../../../domain/usecase/industry/IndustryDelete';
import { industryList } from '../../../domain/usecase/industry/IndustryList';
import { industryUpdate } from '../../../domain/usecase/industry/IndustryUpdate';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1CallerCompanyRepository } from '../../repository/d1/D1CallerCompanyRepository';
import { d1IndustryRepository } from '../../repository/d1/D1IndustryRepository';
import { apiError, respondUseCaseError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { parseJson } from './handlerSupport';

const toIndustry = (value: { id: string; name: string }): IndustrySummary => ({ id: value.id, name: value.name });
const toCompany = (value: {
  id: string;
  name: string;
  industryId: string | null;
  phoneNumbers: readonly string[];
  updatedAt: string;
}): CallerCompanySummary => ({ ...value });

export const callerCompanyIndustryHandlers = (deps: HandlerDependencies): HandlerMap => {
  const callerCompanyRepository = d1CallerCompanyRepository(deps.sql);
  const industryRepository = d1IndustryRepository(deps.sql);
  const auditLogRepository = d1AuditLogRepository(deps.sql);
  const companyDeps = { callerCompanyRepository, industryRepository, auditLogRepository, runtime: deps.runtime };
  const industryDeps = { industryRepository, auditLogRepository, runtime: deps.runtime };
  const tenantIdOf = (c: Parameters<NonNullable<HandlerMap[string]>>[0]) => c.req.param('tenantId') ?? '';
  return {
    'industry.list': async (c) =>
      c.json({ industries: (await industryList({ industryRepository })(tenantIdOf(c))).map(toIndustry) }, 200),
    'industry.create': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, industryWriteSchema);
      if (!body.ok) return body.response;
      const result = await industryCreate(industryDeps)(tenantIdOf(c), body.value.name, session.user.id);
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.json(toIndustry(result.value), 201);
    },
    'industry.update': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, industryWriteSchema);
      if (!body.ok) return body.response;
      const result = await industryUpdate(industryDeps)(
        tenantIdOf(c),
        c.req.param('industryId') ?? '',
        body.value.name,
        session.user.id,
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.json(toIndustry(result.value), 200);
    },
    'industry.delete': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await industryDelete(industryDeps)(
        tenantIdOf(c),
        c.req.param('industryId') ?? '',
        session.user.id,
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.body(null, 204);
    },
    'callerCompany.list': async (c) =>
      c.json(
        { callerCompanies: (await callerCompanyList({ callerCompanyRepository })(tenantIdOf(c))).map(toCompany) },
        200,
      ),
    'callerCompany.create': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, callerCompanyWriteSchema);
      if (!body.ok) return body.response;
      const result = await callerCompanyCreate(companyDeps)(
        { ...body.value, tenantId: tenantIdOf(c) },
        session.user.id,
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.json(toCompany(result.value), 201);
    },
    'callerCompany.update': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, callerCompanyWriteSchema);
      if (!body.ok) return body.response;
      const result = await callerCompanyUpdate(companyDeps)(
        { ...body.value, tenantId: tenantIdOf(c), id: c.req.param('callerCompanyId') ?? '', updatedAt: '' },
        session.user.id,
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.json(toCompany(result.value), 200);
    },
    'callerCompany.delete': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await callerCompanyDelete(companyDeps)(
        tenantIdOf(c),
        c.req.param('callerCompanyId') ?? '',
        session.user.id,
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.body(null, 204);
    },
  };
};
