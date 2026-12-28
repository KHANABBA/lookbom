// Original LOOKBOM profiles. Existing catalogue images were visually reviewed;
// their pixels are not used as textures. Coordinates use canonical face centimeters.
export const HAIR_STYLE_IDS = Object.freeze(['layered', 'bob', 'parting', 'softbob', 'wave', 'color']);
export const HAIR_STYLE_PROFILES = Object.freeze({
  layered: Object.freeze({ id:'layered',label:'쇄골 레이어드',color:'#342721',seed:1103,
    endY:-23.5,width:9.5,depth:8.2,volume:1.04,part:-0.55,opening:0.49,
    wave:0.65,waveFrequency:1.45,curl:1.15,layering:5.0,fringe:'curtain',fringeEnd:-4.0,
    cards:84,layers:3,segments:19,roughness:0.43,anisotropy:0.72 }),
  bob: Object.freeze({ id:'bob',label:'슬릭 보브',color:'#211b18',seed:2207,
    endY:-10.0,width:9.55,depth:8.7,volume:1.0,part:-1.15,opening:0.57,
    wave:0.06,waveFrequency:0.6,curl:0.28,layering:0.45,fringe:'sweep',fringeEnd:-6.5,
    cards:84,layers:3,segments:16,roughness:0.36,anisotropy:0.81 }),
  parting: Object.freeze({ id:'parting',label:'내추럴 가르마',color:'#28201c',seed:3313,
    endY:-2.3,width:8.65,depth:8.0,volume:1.09,part:0.0,opening:0.60,
    wave:0.38,waveFrequency:1.1,curl:0.5,layering:1.65,fringe:'mens',fringeEnd:3.7,
    cards:80,layers:3,segments:15,roughness:0.46,anisotropy:0.65 }),
  softbob: Object.freeze({ id:'softbob',label:'소프트 단발',color:'#3b2c25',seed:4409,
    endY:-8.4,width:9.8,depth:8.45,volume:1.065,part:-0.25,opening:0.52,
    wave:0.24,waveFrequency:0.9,curl:1.9,layering:1.3,fringe:'curtain',fringeEnd:0.8,
    cards:84,layers:3,segments:17,roughness:0.44,anisotropy:0.72 }),
  wave: Object.freeze({ id:'wave',label:'에어리 웨이브',color:'#38291f',seed:5519,
    endY:-34.0,width:10.2,depth:8.65,volume:1.08,part:-0.45,opening:0.49,
    wave:1.65,waveFrequency:2.25,curl:0.65,layering:4.4,fringe:'curtain',fringeEnd:-4.5,
    cards:88,layers:3,segments:24,roughness:0.48,anisotropy:0.68 }),
  color: Object.freeze({ id:'color',label:'소프트 애쉬 브라운',color:'#756454',seed:6619,
    endY:-27.5,width:9.5,depth:8.1,volume:0.99,part:0.0,opening:0.55,
    wave:0.12,waveFrequency:0.85,curl:0.5,layering:1.05,fringe:'center',fringeEnd:-8.0,
    cards:84,layers:3,segments:21,roughness:0.42,anisotropy:0.76 }),
});

export function hairStyleProfile(styleId) {
  if (!HAIR_STYLE_IDS.includes(styleId)) throw Object.assign(new Error('style_unavailable'),{code:'style_unavailable'});
  return HAIR_STYLE_PROFILES[styleId];
}
