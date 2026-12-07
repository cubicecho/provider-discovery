import { DocumentFetchError, InvalidDocumentError, isCredentialsRefusal } from '@cubicecho/discovery-core';
import { describe, expect, it } from 'vitest';
import { discoverProvider, modelsUrl } from '../../src/client/discover-provider.ts';

/**
 * A fetch that answers every request the same way, and remembers what it was asked.
 *
 * @param status - The HTTP status to answer.
 * @param body - The body, as JSON unless it is already a string.
 * @returns The fetch, and the requests it saw.
 */
function fakeFetch(status: number, body: unknown) {
  const seen: { url: string; headers: Headers }[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    seen.push({ url: String(input), headers: new Headers(init?.headers) });
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(text, { status, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, seen };
}

describe('modelsUrl', () => {
  it.each(['http://nas.local:4000/v1', 'http://nas.local:4000/v1/'])('puts models under %s', (base) => {
    expect(modelsUrl(base)).toBe('http://nas.local:4000/v1/models');
  });
});

describe('discoverProvider', () => {
  const base = 'http://nas.local:4000/v1';

  it('lists the models, marking the agents and keeping every field', async () => {
    const { fetch, seen } = fakeFetch(200, {
      object: 'list',
      data: [
        { id: 'qwen3', object: 'model', owned_by: 'llm-router', context_length: 32_768 },
        {
          id: 'helper',
          object: 'model',
          owned_by: 'agent-router',
          agent_core: { kind: 'agent', prompt: [] },
          extra: 1,
        },
      ],
    });
    const discovered = await discoverProvider(base, {}, { fetch, headers: { Authorization: 'Bearer k' } });

    expect(discovered.url).toBe(base);
    expect(discovered.models).toMatchObject([
      { id: 'qwen3', isAgent: false, ownedBy: 'llm-router', contextLength: 32_768 },
      { id: 'helper', isAgent: true, ownedBy: 'agent-router', contextLength: null, entry: { extra: 1 } },
    ]);
    expect(seen[0]?.url).toBe(`${base}/models`);
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer k');
    expect(seen[0]?.headers.get('accept')).toBe('application/json');
  });

  it('leaves out an entry without an id, and reads a mark that is not an agent as a model', async () => {
    const { fetch } = fakeFetch(200, {
      data: [{ object: 'model' }, 'junk', { id: 'a', agent_core: 'agent' }, { id: 'b', agent_core: { kind: 'tool' } }],
    });
    const { models } = await discoverProvider(base, {}, { fetch });
    expect(models.map(({ id, isAgent }) => ({ id, isAgent }))).toEqual([
      { id: 'a', isAgent: false },
      { id: 'b', isAgent: false },
    ]);
  });

  it.each([
    ['JSON without a data array', { object: 'list', models: [] }],
    ['not JSON', 'not json'],
  ])('rejects an answer that is %s', async (_what, body) => {
    await expect(discoverProvider(base, {}, fakeFetch(200, body))).rejects.toBeInstanceOf(InvalidDocumentError);
  });

  it.each([401, 403])('rejects a %i as a credentials refusal', async (status) => {
    const error = await discoverProvider(base, {}, fakeFetch(status, {})).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DocumentFetchError);
    expect(isCredentialsRefusal(error)).toBe(true);
  });

  it('does not take a server error for a credentials refusal', async () => {
    const error = await discoverProvider(base, {}, fakeFetch(500, {})).catch((caught: unknown) => caught);
    expect(isCredentialsRefusal(error)).toBe(false);
  });
});
