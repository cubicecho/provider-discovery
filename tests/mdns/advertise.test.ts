import { describe, expect, it } from 'vitest';
import { advertise, announcedRecord } from '../../src/mdns/advertise.ts';
import { API_OPENAI_CHAT, DEFAULT_BASE_PATH, KIND_AGENTS, KIND_MODELS } from '../../src/mdns/txt-record.ts';

describe('advertise', () => {
  it('rejects, rather than throwing, when a path is not absolute', async () => {
    await expect(advertise({ name: 'nas', port: 4000, path: 'v1' })).rejects.toThrow(/single "\/"/);
  });

  it('rejects a name longer than one DNS label', async () => {
    await expect(advertise({ name: 'x'.repeat(64), port: 4000 })).rejects.toThrow(/fitInstanceName/);
  });

  it('rejects an invalid API style before announcing anything', async () => {
    await expect(advertise({ name: 'nas', port: 4000, apis: ['Open AI'] })).rejects.toThrow(/API style/);
  });
});

describe('announcedRecord', () => {
  it('fills in the defaults for what the options leave out', () => {
    expect(announcedRecord({ name: 'nas', port: 4000 })).toEqual({
      path: DEFAULT_BASE_PATH,
      tls: false,
      apis: [API_OPENAI_CHAT],
      kind: KIND_MODELS,
      requiredHeaders: [],
    });
  });

  it('keeps what the options set', () => {
    const record = {
      path: '/api',
      tls: true,
      apis: ['openai-responses'],
      kind: KIND_AGENTS,
      requiredHeaders: ['Authorization'],
    };
    expect(announcedRecord({ name: 'nas', port: 4000, ...record })).toEqual(record);
  });
});
