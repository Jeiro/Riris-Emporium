import { livePreview } from './mainStore.ts';

export const PREVIEW_READ_ONLY_MESSAGE = 'Changes are turned off on preview links. Use the live site to edit store data.';

// Preview links run unmerged code against the live database: refuse staff writes there.
export function assertStoreWritable(preview: boolean = livePreview) {
  if (preview) throw new Error(PREVIEW_READ_ONLY_MESSAGE);
}
