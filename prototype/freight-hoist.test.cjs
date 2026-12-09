'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('./core.js');

function until(s,done,input={},limit=800){
  for(let i=0;i<limit;i++){
    if(done(s))return;
    C.step(s,input);
  }
  assert.fail(`Stalled in ${C.NAMES[s.room]} at ${s.p.x.toFixed(1)}, ${s.p.y.toFixed(1)}`);
}

function boardFromDepot(){
  const s=C.createGame();
  C.enterRoom(s,9,C.W-C.ROVER_W,C.GROUND_Y);
  until(s,s=>s.room===31,{right:true});
  until(s,s=>s.p.x>=67,{right:true});
  until(s,s=>s.p.vx===0);
  until(s,s=>C.freightHoist(s.t).y===154&&C.freightHoist(s.t).stopped);
  C.step(s,{jumpPressed:true});
  until(s,s=>s.p.grounded&&s.p.y+s.p.h<160);
  return s;
}

test('rover boards the freight sling with a stock jump, docks at the repair balcony and exits east',()=>{
  const s=boardFromDepot();
  const offset=s.p.x-C.freightHoist(s.t).x;
  until(s,s=>C.freightHoist(s.t).x+C.freightHoist(s.t).w===C.FREIGHT_DOCK.x);
  assert.ok(Math.abs(s.p.x-C.freightHoist(s.t).x-offset)<0.001);
  assert.equal(s.p.y+s.p.h,C.FREIGHT_DOCK.y);
  until(s,s=>C.near(s.p,C.FREIGHT_SERVICE,10),{right:true});
  s.hp.rover=2;
  C.step(s,{interactPressed:true});
  assert.equal(s.mode,'rover');
  assert.equal(s.hp.rover,C.maxHealth(s));
  assert.ok(s.events.some(e=>e.type==='repair'));
  until(s,s=>s.room===11,{right:true});
  assert.equal(s.deaths,0);
});

test('parked rover and pilot share the rising sling, pause together and can reboard',()=>{
  const s=boardFromDepot();
  C.step(s,{interactPressed:true});
  assert.equal(s.mode,'pilot');
  assert.ok(s.parked);
  const gap=s.p.x-s.parked.x;
  until(s,s=>C.freightHoist(s.t).y<135);
  const paused=[s.parked.y,s.p.y,s.t];
  C.step(s,{mapPressed:true});
  for(let i=0;i<40;i++)C.step(s,{});
  assert.deepEqual([s.parked.y,s.p.y,s.t],paused);
  C.step(s,{mapPressed:true});
  until(s,s=>C.freightHoist(s.t).x>185);
  assert.ok(Math.abs(s.p.x-s.parked.x-gap)<0.001);
  assert.ok(Math.abs(s.p.y+s.p.h-s.parked.y-s.parked.h)<0.001);
  const parkedX=s.parked.x;
  C.step(s,{interactPressed:true});
  assert.equal(s.mode,'rover');
  assert.equal(s.parked,null);
  assert.ok(Math.abs(s.p.x-parkedX)<2);
});

test('upper dock holds a waiting rover while the empty trolley returns for the westbound trip',()=>{
  const s=boardFromDepot();
  until(s,s=>C.freightHoist(s.t).x+C.freightHoist(s.t).w===C.FREIGHT_DOCK.x);
  until(s,s=>s.p.x>C.FREIGHT_DOCK.x+7,{right:true});
  until(s,s=>s.p.vx===0);
  const parkedOnDock=s.p.x;
  until(s,s=>C.freightHoist(s.t).y===154);
  assert.equal(s.p.x,parkedOnDock);
  assert.equal(s.p.y+s.p.h,C.FREIGHT_DOCK.y);
  until(s,s=>C.freightHoist(s.t).x+C.freightHoist(s.t).w===C.FREIGHT_DOCK.x);
  until(s,s=>s.p.x<239,{left:true});
  until(s,s=>s.p.vx===0);
  until(s,s=>C.freightHoist(s.t).y===154);
  assert.ok(s.p.x<90);
  assert.equal(s.p.y+s.p.h,154);
  until(s,s=>s.room===9,{left:true});
  assert.equal(s.deaths,0);
});

test('the fixed transfer below the sling works from both sides without a jump',()=>{
  for(const [from,direction] of [[9,'right'],[11,'left']]){
    const s=C.createGame();
    s.flags.yardPower=true;
    C.enterRoom(s,from,direction==='right'?C.W-C.ROVER_W:2,C.GROUND_Y);
    until(s,s=>s.room===31,{[direction]:true});
    until(s,s=>C.near(s.p,C.YARD.returnGate,9),{[direction]:true});
    assert.equal(s.p.y,C.GROUND_Y);
    C.step(s,{interactPressed:true});
    assert.equal(s.room,25);
  }
});
