// A missing selection is unknown, never an inferred hair property.
export const HAIR_PROFILE_VALUES=Object.freeze({
  texture:Object.freeze(['직모','반곱슬','곱슬']),
  thickness:Object.freeze(['가는','보통','굵은']),
  density:Object.freeze(['적음','보통','많음']),
  damage:Object.freeze(['적음','보통','많음']),
  time:Object.freeze(['5분 이내','10분 이내','15분 이상'])
});
const thicknessAliases=Object.freeze({'가는 편':'가는','가늘음':'가는','굵음':'굵은'});
export function selectedHairValues(profile) {
  if(!profile||typeof profile!=='object'||Array.isArray(profile))return {};
  const selected={};
  for(const [key,values] of Object.entries(HAIR_PROFILE_VALUES)) {
    let value=profile[key];
    if(typeof value==='string'&&key==='thickness'&&Object.hasOwn(thicknessAliases,value))value=thicknessAliases[value];
    if(typeof value==='string'&&values.includes(value))selected[key]=value;
  }
  return selected;
}
