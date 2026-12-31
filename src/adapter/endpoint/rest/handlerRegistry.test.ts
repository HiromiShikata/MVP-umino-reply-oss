import { describe, expect, it } from 'vitest';
import { API_V1_ENDPOINTS } from '../../../contract/v1/endpoints';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createHandlerRegistry, mergeHandlerMaps } from './handlerRegistry';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { createFixtureDatabase } from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';

const handler = async () => new Response(null, { status: 204 });

describe('mergeHandlerMaps', () => {
  it('combines handler maps', () => {
    const first: HandlerMap = { 'session.create': handler };
    const second: HandlerMap = { 'session.read': handler };

    expect(mergeHandlerMaps([first, second])).toEqual({
      'session.create': handler,
      'session.read': handler,
    });
  });

  it('throws the duplicate endpoint id', () => {
    const duplicateId = 'session.create';

    expect(() => mergeHandlerMaps([{ [duplicateId]: handler }, { [duplicateId]: handler }])).toThrow(duplicateId);
  });
});

describe('createHandlerRegistry', () => {
  it('contains exactly the handlers for implemented endpoints', async () => {
    const { db } = await createFixtureDatabase();
    const dependencies: HandlerDependencies = {
      sql: nodeSqliteClient(db),
      runtime: webCryptoRuntime(),
      passwordHasher: webCryptoPasswordHasher(1),
      secureCookies: false,
      recordings: createInMemoryRecordingFileStore(),
      publicBaseUrl: 'https://reply.example.test',
      inquiryServiceState: 'released',
    };

    const registry = createHandlerRegistry(dependencies);
    const implementedEndpointIds = API_V1_ENDPOINTS.filter(({ implemented }) => implemented).map(({ id }) => id);

    expect(Object.keys(registry).sort()).toEqual(implementedEndpointIds.sort());
  });
});
