import test from 'node:test';
import assert from 'node:assert/strict';
import {HAIR_STYLE_IDS,HAIR_STYLE_PROFILES,hairStyleProfile} from '../web/browser-hair/styles.mjs';
import {generateHairGeometry} from '../web/browser-hair/geometry.mjs';

test('all six catalogue hairstyles have owned independent profiles and finite mobile geometry',()=>{
  assert.deepEqual(HAIR_STYLE_IDS,['layered','bob','parting','softbob','wave','color']);
  const signatures=new Set();
  for(const id of HAIR_STYLE_IDS){
    const data=generateHairGeometry(id),profile=hairStyleProfile(id);
    assert.equal(profile.id,id);assert.equal(data.stats.styleId,id);
    assert.equal(data.positions.length,data.normals.length);assert.equal(data.positions.length,data.colors.length);
    assert.equal(data.uvs.length/2,data.positions.length/3);
    assert.ok(data.stats.triangles>9000&&data.stats.triangles<34000);
    assert.ok(data.stats.cards>300);
    assert.ok([...data.positions,...data.normals,...data.uvs,...data.colors].every(Number.isFinite));
    assert.ok([...data.indices].every(index=>index>=0&&index<data.positions.length/3));
    assert.ok([...data.uvs].every(value=>value>=0&&value<=1));
    for(let n=0;n<data.normals.length;n+=3)assert.ok(Math.abs(Math.hypot(...data.normals.slice(n,n+3))-1)<0.00001);
    signatures.add(JSON.stringify([data.stats.bounds,profile.color,profile.fringe,profile.wave]));
  }
  assert.equal(signatures.size,6);
});

test('reference lengths, ash tone and wave structure are not bob remappings',()=>{
  const models=Object.fromEntries(HAIR_STYLE_IDS.map(id=>[id,generateHairGeometry(id)]));
  assert.ok(models.wave.stats.bounds.min[1]<models.color.stats.bounds.min[1]);
  assert.ok(models.color.stats.bounds.min[1]<models.layered.stats.bounds.min[1]);
  assert.ok(models.layered.stats.bounds.min[1]<models.bob.stats.bounds.min[1]-8);
  assert.ok(models.parting.stats.bounds.min[1]>models.softbob.stats.bounds.min[1]+4);
  assert.ok(HAIR_STYLE_PROFILES.softbob.curl>HAIR_STYLE_PROFILES.bob.curl);
  assert.ok(HAIR_STYLE_PROFILES.wave.wave>HAIR_STYLE_PROFILES.color.wave*8);
  assert.notEqual(HAIR_STYLE_PROFILES.color.color,HAIR_STYLE_PROFILES.bob.color);
});

test('geometry is deterministic and unknown styles fail without a silent fallback',()=>{
  const first=generateHairGeometry('wave'),again=generateHairGeometry('wave');
  assert.deepEqual(first.positions,again.positions);assert.deepEqual(first.indices,again.indices);
  for(const id of ['stock','BOB','',null,'__proto__'])assert.throws(()=>generateHairGeometry(id),{code:'style_unavailable'});
});

test('all generated cards have usable UV area and non-degenerate triangles',()=>{
  for(const id of HAIR_STYLE_IDS){
    const data=generateHairGeometry(id),p=data.positions;
    for(let i=0;i<data.indices.length;i+=3){
      const a=data.indices[i]*3,b=data.indices[i+1]*3,c=data.indices[i+2]*3;
      const ab=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],ac=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]];
      const area=Math.hypot(ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]);
      assert.ok(area>1e-8,id+' degenerate triangle '+i/3);
    }
  }
});
