'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mount,hitDistance}=require('./worklights.js');
const C=require('./core.js');

test('work lamps stop at the near wall and pass clear of parallel floors',()=>{
  const wall={x:40,y:30,w:2,h:50};
  const floor={x:0,y:60,w:90,h:4};
  assert.equal(hitDistance(15,45,1,0,wall,90),25);
  assert.equal(hitDistance(75,45,-1,0,wall,90),33);
  assert.equal(hitDistance(15,45,1,0,floor,90),90);
  assert.equal(hitDistance(15,45,0,1,floor,90),15);
  assert.equal(hitDistance(15,45,-1,0,wall,90),90);
  assert.equal(hitDistance(40,45,1,0,wall,90),0);
});

test('the chassis lamps follow both wheel walls and the helmet follows overhead aim',()=>{
  const s=C.createGame();
  const standing=mount(s);assert(Math.cos(standing.angle)>.95);
  s.p.face=-1;const left=mount(s);assert(Math.cos(left.angle)<-.95);assert(left.x<standing.x);
  for(const wallSide of [-1,1]){
    Object.assign(s.p,{climbing:true,wallSide});
    const climbing=mount(s);
    assert(Math.sin(climbing.angle)<-.95);
    assert(wallSide===1?climbing.x<s.p.x+s.p.w:climbing.x>s.p.x);
  }
  C.enterRoom(s,7,155,105);
  for(const [aimX,aimY] of [[0,1],[0,-1],[1,0],[-1,0]]){
    Object.assign(s.p,{aimX,aimY});
    const helmet=mount(s);
    assert(Math.abs(Math.cos(helmet.angle)-aimX)<1e-8);
    assert(Math.abs(Math.sin(helmet.angle)-aimY)<1e-8);
  }
});
