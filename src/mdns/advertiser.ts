/**
 * Keeping a provider's mDNS announcement in step with a setting that can change while the process runs.
 */

import {
  type Advertisement,
  type Advertiser,
  type AdvertiserDeps as CoreAdvertiserDeps,
  createAdvertiser as createCoreAdvertiser,
} from '@cubicecho/discovery-core/mdns';
import { type AdvertiseOptions, advertise } from './advertise.ts';

/** What the advertiser needs from its host: discovery-core's, with `start` defaulting to `advertise`. */
export interface AdvertiserDeps extends Omit<CoreAdvertiserDeps<AdvertiseOptions>, 'start'> {
  /**
   * Starts the announcement; replaced in tests.
   *
   * @defaultValue `advertise`
   */
  start?: (options: AdvertiseOptions) => Promise<Advertisement>;
}

/**
 * An advertiser for one provider endpoint that announces nothing until the first `sync`.
 *
 * @param deps - The setting, what to announce, the log and optionally the announcer.
 * @returns The advertiser.
 *
 * @remarks
 * discovery-core's advertiser, announcing with `advertise`. Calls run one after another, so a quick on-off-on never
 * runs two announcements, and one that fails (the name is taken, multicast is blocked) is logged and tried again on
 * the next `sync`. `options()` is read when an announcement starts, so a changed port or path takes effect on the
 * next one.
 */
export function createAdvertiser(deps: AdvertiserDeps): Advertiser {
  return createCoreAdvertiser({ ...deps, start: deps.start ?? ((options) => advertise(options)) });
}
