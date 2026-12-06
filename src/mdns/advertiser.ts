/**
 * Keeping one mDNS announcement per provider endpoint in step with settings that can change while the process runs.
 */

import {
  type Advertisement,
  type Advertiser,
  createEndpointsAdvertiser,
  type EndpointsAdvertiserDeps,
} from '@cubicecho/discovery-core/mdns';
import { type AdvertiseOptions, advertise } from './advertise.ts';
import { API_OPENAI_CHAT, DEFAULT_BASE_PATH, KIND_MODELS } from './txt-record.ts';

/** What the advertiser needs from its host. */
export interface AdvertiserDeps extends Omit<EndpointsAdvertiserDeps<AdvertiseOptions>, 'fingerprint' | 'start'> {
  /**
   * Starts one announcement; replaced in tests.
   *
   * @defaultValue `advertise`
   */
  start?: (options: AdvertiseOptions) => Promise<Advertisement>;
}

/**
 * What an endpoint announces, the same however its options were written, to tell when it changed.
 *
 * @param endpoint - Its options.
 * @returns The fields that go into the announcement, defaults filled in and lists sorted, as JSON.
 */
function fingerprintOf(endpoint: AdvertiseOptions): string {
  const {
    port,
    path = DEFAULT_BASE_PATH,
    tls = false,
    apis = [API_OPENAI_CHAT],
    kind = KIND_MODELS,
    requiredHeaders = [],
    host = null,
  } = endpoint;
  return JSON.stringify([port, path, tls, [...apis].sort(), kind, [...requiredHeaders].sort(), host]);
}

/**
 * An advertiser for a host's provider endpoints that announces nothing until the first `sync`.
 *
 * @param deps - The setting, the endpoints, the log and optionally the announcer of one endpoint.
 * @returns The advertiser.
 *
 * @remarks
 * discovery-core's `createEndpointsAdvertiser`, announcing with `advertise`. Calls run one after another, so a quick
 * on-off-on never announces an endpoint twice. An endpoint whose options changed is stopped and announced again. One
 * that could not be announced (its name is taken, multicast is blocked) is logged, and the next `sync` tries it again;
 * the others are unaffected.
 */
export function createAdvertiser(deps: AdvertiserDeps): Advertiser {
  return createEndpointsAdvertiser({
    ...deps,
    fingerprint: fingerprintOf,
    start: deps.start ?? ((options) => advertise(options)),
  });
}
