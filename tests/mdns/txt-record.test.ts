import { describe, expect, it } from 'vitest';
import {
  API_OPENAI_CHAT,
  buildTxtRecord,
  DEFAULT_BASE_PATH,
  KIND_AGENTS,
  KIND_MODELS,
  type ProviderTxtRecord,
  parseTxtRecord,
} from '../../src/mdns/txt-record.ts';

const plain: ProviderTxtRecord = {
  path: '/v1',
  tls: false,
  apis: [API_OPENAI_CHAT],
  kind: KIND_MODELS,
  requiredHeaders: [],
};

describe('buildTxtRecord', () => {
  it('writes the version, path, api and kind, and tls and headers only when there are some', () => {
    expect(buildTxtRecord(plain)).toEqual({ txtvers: '1', path: '/v1', api: 'openai-chat', kind: 'models' });
    const full = { ...plain, tls: true, kind: KIND_AGENTS, requiredHeaders: ['Authorization', 'X-Api-Key'] };
    expect(buildTxtRecord(full)).toEqual({
      txtvers: '1',
      path: '/v1',
      api: 'openai-chat',
      kind: 'agents',
      tls: '1',
      headers: 'Authorization,X-Api-Key',
    });
  });

  it.each(['v1', '//evil.example/v1', 'https://evil.example/v1'])('rejects the path %s', (path) => {
    expect(() => buildTxtRecord({ ...plain, path })).toThrow(/single "\/"/);
  });

  it.each(['X Key', 'a,b', ''])('rejects the header name "%s"', (name) => {
    expect(() => buildTxtRecord({ ...plain, requiredHeaders: [name] })).toThrow(/not an HTTP header name/);
  });

  it.each(['OpenAI', 'a,b', '-chat', ''])('rejects the API style "%s"', (name) => {
    expect(() => buildTxtRecord({ ...plain, apis: [name] })).toThrow(/not an API style name/);
  });

  it('rejects a provider that speaks no API', () => {
    expect(() => buildTxtRecord({ ...plain, apis: [] })).toThrow(/at least one/);
  });
});

describe('parseTxtRecord', () => {
  it('round-trips what buildTxtRecord writes', () => {
    const record = { ...plain, path: '/api/v1', tls: true, kind: KIND_AGENTS, requiredHeaders: ['Authorization'] };
    expect(parseTxtRecord(buildTxtRecord(record))).toEqual(record);
  });

  it('fills in defaults for a record that is missing or from someone else', () => {
    const defaults = { ...plain, path: DEFAULT_BASE_PATH };
    expect(parseTxtRecord(undefined)).toEqual(defaults);
    expect(parseTxtRecord({ version: '0.0.1', endpoint: 'x' })).toEqual(defaults);
  });

  it('keeps an API style it does not know, beside one it does', () => {
    expect(parseTxtRecord({ api: 'openai-chat, openai-responses' }).apis).toEqual(['openai-chat', 'openai-responses']);
  });

  it('reads a kind it does not know as models', () => {
    expect(parseTxtRecord({ kind: 'tools' }).kind).toBe(KIND_MODELS);
  });

  it('ignores a path that would point at another host, and anything in a list that is not a name', () => {
    const record = parseTxtRecord({ path: '//evil.example/v1', api: 'Bad Style,,', headers: ' Authorization , x y' });
    expect(record).toEqual({ ...plain, requiredHeaders: ['Authorization'] });
  });
});
