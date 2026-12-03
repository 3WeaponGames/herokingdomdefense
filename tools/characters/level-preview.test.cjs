'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {setup,Node,Vec2}=require('../testing/backend-gameplay-harness.cjs');
function fixture(){
  const requests=[],retired=[],h=setup();
  const B=h.load('KinghtFallBuildBarracks').default,b=new B();
  Object.assign(b,{node:new Node(),buildInfo:{cfg:{level:2,Data:[1,90001,1]}},getPos:()=>new Vec2(),
    loadPrefab(){assert.fail('Barracks roster setup must not load a separate offer preview');}});
  h.g.addSoldier=(id,done)=>requests.push({id,done});
  h.d.delSoldier=unit=>retired.push(unit);
  function deliver(index){
    const {id,done}=requests[index];
    const unit={node:new Node(),cfg:{ID:id},setParent(owner){this.outBuild=owner;},initBuffData(){},
      setNew(){this.updated=true;},isDead:()=>false};
    done(unit);
    return unit;
  }
  return{b,requests,retired,deliver};
}
test('barracks setup creates only the authored roster and living allies follow the live logical level',()=>{
  const f=fixture();f.b.initSoldier();const unit=f.deliver(0);
  assert.equal(f.b.enemyList.length,1);
  assert.equal(f.b.enemyList[0],unit);
  assert.equal(unit.cfg.ID,90001);
  assert.equal(unit.outBuild,f.b);
  assert.equal(unit.outBuild.buildInfo.cfg.level,2);
  f.b.buildInfo.cfg={level:3,Data:[1,90001,1]};f.b.initSoldier();
  assert.equal(f.requests.length,1,'same-type upgrades keep living allies');
  assert.equal(unit.outBuild.buildInfo.cfg.level,3);
  assert(unit.updated);
});
test('obsolete and destroyed barracks roster callbacks release the arriving ally without binding it',()=>{
  const f=fixture();f.b.initSoldier();f.b.buildInfo.cfg={level:1,Data:[1,90002,1]};f.b.initSoldier();
  const obsolete=f.deliver(0);
  assert.deepEqual(f.retired,[obsolete]);
  assert.equal(obsolete.outBuild,undefined);
  assert.equal(f.b.enemyList.length,0);
  const current=f.deliver(1);
  assert.equal(current.cfg.ID,90002);
  assert.equal(f.b.enemyList[0],current);
  const gone=fixture();gone.b.initSoldier();gone.b.node.destroyed=true;
  assert.deepEqual(gone.retired,[gone.deliver(0)]);
  assert.equal(gone.b.enemyList.length,0);
});
