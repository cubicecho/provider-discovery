import { DocumentFetchError } from '@cubicecho/discovery-core';
import { describe, expect, it } from 'vitest';
import type { DiscoveredProvider } from '../../src/client/discover-provider.ts';
import { type ProviderEndpoint, toProviderEndpoint } from '../../src/mdns/browse.ts';
import { createProviderTracker, type LanProvider } from '../../src/mdns/provider-tracker.ts';

/**
 * A provider endpoint as browsing would report it.
 *
 * @param name - The instance name.
 * @param [address] - Its IPv4 address.
 * @param [txt] - Its TXT record.
 * @returns The endpoint.
 */
function endpoint(name: string, address = '192.168.1.20', txt: Record<string, string> = {}): ProviderEndpoint {
  return toProviderEndpoint({ name, host: `${name}.local`, port: 4000, addresses: [address], txt });
}

/**
 * What a provider lists, for tests to start from.
 *
 * @param url - The base URL asked.
 * @param ids - Its model ids; one ending in `!` is an agent.
 * @returns The answer, as `discoverProvider` would give it.
 */
function listed(url: string, ...ids: string[]): DiscoveredProvider {
  const models = ids.map((raw) => {
    const isAgent = raw.endsWith('!');
    const id = isAgent ? raw.slice(0, -1) : raw;
    const entry = isAgent ? { id, agent_core: { kind: 'agent' } } : { id };
    return { id, isAgent, ownedBy: null, contextLength: null, entry };
  });
  return { url, models };
}

/**
 * A tracker over a fake network whose answers the test sets by URL, recording every report.
 *
 * @returns The tracker, the answers by base URL, and the events and errors it reported.
 */
function setup() {
  const answers = new Map<string, DiscoveredProvider | Error>();
  const events: string[] = [];
  const errors: Error[] = [];
  const describeModels = (provider: LanProvider) =>
    provider.discovered?.models.map((model) => (model.isAgent ? `${model.id}!` : model.id)).join(',') ?? '-';
  const tracker = createProviderTracker(
    {
      onUp: (provider) => events.push(`up ${provider.key} ${describeModels(provider)}`),
      onDown: (provider) => events.push(`down ${provider.key}`),
      onError: (error) => errors.push(error),
    },
    async (found) => {
      const answer = answers.get(found.url) ?? new Error(`nothing at ${found.url}`);
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    },
    { entryFailureLimit: 2 },
  );
  return { tracker, answers, events, errors };
}

describe('createProviderTracker', () => {
  const nas = endpoint('Agents on nas', '192.168.1.20', { kind: 'agents', headers: 'Authorization' });

  it('reports a provider up, keyed by instance name, with its models and how to call it', async () => {
    const { tracker, answers, events } = setup();
    answers.set(nas.url, listed(nas.url, 'helper!', 'coder!'));
    await tracker.hostUp(nas);
    expect(events).toEqual(['up Agents on nas helper!,coder!']);
    expect(tracker.providers()[0]?.connection).toEqual({
      url: 'http://192.168.1.20:4000/v1',
      kind: 'agents',
      requiredHeaders: ['Authorization'],
    });
  });

  it('reports a provider again only when its models change', async () => {
    const { tracker, answers, events } = setup();
    answers.set(nas.url, listed(nas.url, 'helper!'));
    await tracker.hostUp(nas);
    await tracker.refresh();
    answers.set(nas.url, listed(nas.url, 'helper!', 'coder!'));
    await tracker.refresh();
    expect(events).toEqual(['up Agents on nas helper!', 'up Agents on nas helper!,coder!']);
  });

  it('reports a provider that wants a key with its models unknown, and again once it lists them', async () => {
    const { tracker, answers, events, errors } = setup();
    answers.set(nas.url, new DocumentFetchError('401', `${nas.url}/models`, 401));
    await tracker.hostUp(nas);
    answers.set(nas.url, listed(nas.url, 'helper!'));
    await tracker.refresh();
    expect(events).toEqual(['up Agents on nas -', 'up Agents on nas helper!']);
    expect(errors).toEqual([]);
  });

  it('reports it again when it moves address, and down when it leaves', async () => {
    const { tracker, answers, events } = setup();
    const moved = endpoint('Agents on nas', '192.168.1.99', { kind: 'agents' });
    answers.set(nas.url, listed(nas.url, 'helper!'));
    answers.set(moved.url, listed(moved.url, 'helper!'));
    await tracker.hostUp(nas);
    await tracker.hostUp(moved);
    tracker.hostDown(moved);
    expect(events).toEqual(['up Agents on nas helper!', 'up Agents on nas helper!', 'down Agents on nas']);
    expect(tracker.providers()).toEqual([]);
  });

  it('keeps a provider through failed reads until the failure limit, reporting each failure', async () => {
    const { tracker, answers, events, errors } = setup();
    answers.set(nas.url, listed(nas.url, 'helper!'));
    await tracker.hostUp(nas);
    answers.set(nas.url, new DocumentFetchError('down', `${nas.url}/models`, null));
    await tracker.refresh();
    expect(events).toEqual(['up Agents on nas helper!']);
    await tracker.refresh();
    expect(events).toEqual(['up Agents on nas helper!', 'down Agents on nas']);
    expect(errors.length).toBeGreaterThan(0);
  });
});
