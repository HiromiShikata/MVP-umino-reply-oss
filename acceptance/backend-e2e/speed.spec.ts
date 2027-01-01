import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { WebSettingsDto } from '../../src/contract/v1/dto';
import {
  apiContext,
  apiJson,
  markNotRun,
  notRunIfNotImplemented,
  seedAccount,
  signIn,
  tenantList,
  visitorContext,
  visitorHeaders,
} from '../helpers';
import { measureFirstCharacter, NotImplementedError, nearestRank } from '../speed';
import { parseVisitorEvents } from '../trial';

const baseURL = process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808';

const groups = 4;
const answersPerGroup = [9, 9, 9, 3] as const;

test.describe
  .serial('first answer characters on the web', () => {
    const measurements: number[] = [];

    for (let group = 0; group < groups; group += 1) {
      test(`first answer characters, group ${group + 1} of ${groups}`, async () => {
        const api = await apiContext(baseURL);
        await signIn(api, await seedAccount('owner'));
        const tenant = (await tenantList(api))[0];
        if (!tenant) throw new Error('The product API returned no tenant for the speed test');
        const webSettings = await apiJson<WebSettingsDto>(api, 'GET', `/api/v1/tenants/${tenant.id}/settings/web`);
        const visitor = await visitorContext(baseURL, webSettings.allowedOrigins);
        const speedIp = `acceptance-speed-${group + 1}`;
        const inquiry = await visitor.post(`/api/v1/visitor/widgets/${webSettings.siteCode}/inquiries`, {
          headers: { 'cf-connecting-ip': speedIp },
          data: { question: 'acceptance question' },
        });
        notRunIfNotImplemented(inquiry.status(), 'POST /api/v1/visitor/widgets/:siteCode/inquiries');
        expect(inquiry.status()).toBe(200);
        const started = parseVisitorEvents(await inquiry.text()).find(
          (event) => 'inquiryId' in event && 'visitorToken' in event,
        );
        if (!started) throw new Error('the inquiry stream has no started event');
        const created = started as { inquiryId: string; visitorToken: string };
        try {
          for (let index = 0; index < (answersPerGroup[group] ?? 0); index += 1) {
            measurements.push(
              await measureFirstCharacter(new URL(`/api/v1/visitor/inquiries/${created.inquiryId}/messages`, baseURL), {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  'cf-connecting-ip': speedIp,
                  ...visitorHeaders(webSettings.allowedOrigins),
                },
                body: JSON.stringify({ visitorToken: created.visitorToken, question: `acceptance question ${index}` }),
              }),
            );
          }
        } catch (error) {
          if (error instanceof NotImplementedError) markNotRun(error.message);
          throw error;
        }
        await visitor.dispose();
        await api.dispose();
      });
    }

    test('the 90th percentile of first answer characters on the web is at most two seconds', () => {
      expect(measurements.length).toBe(30);
      const p90 = Math.round(nearestRank(measurements, 90));
      console.log(`web first characters: n=30 p90=${p90} ms`);
      const resultFile = process.env.ACCEPTANCE_SPEED_RESULT_FILE;
      if (resultFile) writeFileSync(resultFile, `${p90}\n`);
      expect(nearestRank(measurements, 90)).toBeLessThanOrEqual(2000);
    });
  });
