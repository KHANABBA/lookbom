const LIVE_PROVIDERS=new Set(['lookbom-web-ar','snap']);
const LEGACY_LIVE_MODELS=new Set(['LOOKBOM WebAR','Snap Camera Kit AR']);

/** Camera overlays are local previews; they must not be described as server AI edits. */
export function isRealtimeHair(record) {
  if(!record)return false;
  if(record.provider)return LIVE_PROVIDERS.has(record.provider);
  return LEGACY_LIVE_MODELS.has(record.model);
}
