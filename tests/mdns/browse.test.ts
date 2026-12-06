import { describe, expect, it } from 'vitest';
import { toProviderEndpoint } from '../../src/mdns/browse.ts';

describe('toProviderEndpoint', () => {
  const service = {
    name: 'Agents on nas',
    host: 'nas.local',
    port: 4000,
    addresses: ['fe80::1', '192.168.1.20'],
    txt: { txtvers: '1', path: '/v1', api: 'openai-chat', kind: 'agents', headers: 'Authorization' },
  };

  it('builds the base URL from the IPv4 address and the TXT path, and keeps the kind and header names', () => {
    expect(toProviderEndpoint(service)).toMatchObject({
      origin: 'http://192.168.1.20:4000',
      url: 'http://192.168.1.20:4000/v1',
      txt: { kind: 'agents', requiredHeaders: ['Authorization'] },
    });
  });

  it('falls back to the mDNS name, and uses https when tls is on', () => {
    const endpoint = toProviderEndpoint({ ...service, addresses: ['fe80::1'], txt: { ...service.txt, tls: '1' } });
    expect(endpoint.url).toBe('https://nas.local:4000/v1');
  });

  it('copes with a service that announced no addresses or TXT', () => {
    const endpoint = toProviderEndpoint({ name: 'bare', host: 'bare.local', port: 80 });
    expect(endpoint).toMatchObject({ addresses: [], url: 'http://bare.local/v1', txt: { kind: 'models' } });
  });
});
