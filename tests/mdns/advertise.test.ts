import { describe, expect, it } from 'vitest';
import { advertise } from '../../src/mdns/advertise.ts';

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
