/* eslint-disable @typescript-eslint/no-var-requires */

/**
 * The version of the app the shop installed. The desktop app passes it in,
 * because the root package.json is not copied next to the backend. When the
 * backend runs from the source folder it reads that file itself.
 */
function readVersion(): string {
  if (process.env.CHAPTER_ONE_APP_VERSION) return process.env.CHAPTER_ONE_APP_VERSION;
  try {
    return require('../../../package.json').version;
  } catch {
    return require('../../package.json').version;
  }
}

export const APP_VERSION: string = readVersion();
