'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('./core.js');
const gallery=C.ORE_GALLERY;

function travel(s,dir,arrived,limit=300){
  for(let i=0;i<limit;i++){
    if(arrived())return;
    C.step(s,dir>0?{right:true}:dir<0?{left:true}:{});
  }
  assert.fail(`Missed destination in room ${s.room} at ${s.p.x},${s.p.y}`);
}
const on=(s,ledge)=>s.p.grounded&&s.p.y+s.p.h===ledge.y;
const hasBridge=s=>C.solids(s).some(b=>b.structure==='ore-cart');

function dispatchFrom(s,west){
  const dir=west?1:-1,step=gallery.steps[west?0:1];
  C.enterRoom(s,8,west?2:C.W-C.ROVER_W-2);
  C.step(s,{});
  C.step(s,{interactPressed:true});
  assert.equal(s.mode,'pilot');
  C.step(s,{});
  assert.ok(s.p.grounded);
  C.step(s,{jumpPressed:true});
  travel(s,0,()=>on(s,step));
  travel(s,dir,()=>west?s.p.x>=68:s.p.x<=310);
  C.step(s,{jumpPressed:true,right:west,left:!west});
  travel(s,dir,()=>on(s,gallery.catwalk));
  travel(s,dir,()=>C.entranceAt(s)?.action==='ore-dispatch');
  const waiting=C.oreCart(s);
  assert.equal(waiting.progress,0);
  assert.equal(waiting.moving,false);
  assert.equal(hasBridge(s),false);
  C.step(s,{interactPressed:true});
  assert.ok(s.events.some(e=>e.type==='ore-dispatch'));
  assert.equal(C.oreCart(s).moving,true);
  assert.equal(C.entranceAt(s),null);
}

test('a pilot can climb to dispatch from either bank, watch the carriage arrive, then board and drive across both seams',()=>{
  for(const west of [true,false]){
    const s=C.createGame(),dir=west?1:-1;
    dispatchFrom(s,west);
    const waiting=C.oreCart(s);
    for(let i=0;i<60;i++)C.step(s,{});
    const moving=C.oreCart(s);
    assert.ok(moving.x<waiting.x&&moving.y<waiting.y&&moving.progress>0&&moving.progress<1);
    assert.equal(hasBridge(s),false);
    travel(s,0,()=>C.oreCart(s).docked);
    assert.ok(s.events.some(e=>e.type==='ore-dock'));
    assert.equal(C.oreCart(s).y,C.FLOOR);
    assert.ok(hasBridge(s));
    travel(s,-dir,()=>C.entranceAt(s)?.action==='board');
    C.step(s,{interactPressed:true});
    assert.equal(s.mode,'rover');
    travel(s,dir,()=>s.room===(west?9:29));
    travel(s,-dir,()=>s.room===(west?29:9),410);
    assert.equal(s.deaths,0);
  }
});

test('even with magnetic wheels a running gap jump returns the rover to its original bank',()=>{
  for(const west of [true,false]){
    const s=C.createGame(),dir=west?1:-1;
    s.flags.magnet=s.flags.drained=true;
    C.enterRoom(s,8,west?36:320);
    travel(s,dir,()=>west?s.p.x>=gallery.gap.x-2:s.p.x+s.p.w<=gallery.gap.x+gallery.gap.w+2);
    assert.ok(s.p.grounded);
    for(let i=0;i<100;i++){
      C.step(s,{right:west,left:!west,jumpPressed:i===0,up:true});
      if(s.message.startsWith('Pit winch'))break;
    }
    assert.match(s.message,/Pit winch/);
    assert.equal(s.room,8);
    assert.ok(west?s.p.x+s.p.w<=gallery.gap.x:s.p.x>=gallery.gap.x+gallery.gap.w);
    assert.equal(C.oreCart(s).docked,false);
  }
});

test('the trolley keeps travel across preview, recovery and save/restore, and stays docked',()=>{
  const s=C.createGame();
  dispatchFrom(s,true);
  for(let i=0;i<72;i++)C.step(s,{});
  const moving=C.oreCart(s);
  assert.ok(moving.moving&&moving.progress>0);
  C.recover(s);
  assert.deepEqual(C.oreCart(s),moving);
  const loaded=C.restore(JSON.parse(JSON.stringify(C.serialize(s))));
  assert.deepEqual(C.oreCart(loaded),moving);
  C.enterRoom(loaded,29,310);
  assert.deepEqual(C.oreCart(C.previewRoom(loaded,8)),moving);
  C.step(loaded,{pausePressed:true});
  for(let i=0;i<17;i++)C.step(loaded,{});
  assert.deepEqual(C.oreCart(loaded),moving);
  C.step(loaded,{pausePressed:true});
  travel(loaded,0,()=>C.oreCart(loaded).docked);
  assert.ok(hasBridge(C.previewRoom(loaded,8)));
  assert.ok(C.oreCart(C.restore(C.serialize(loaded))).docked);
});

test('a pre-gallery save can approach from the depot and run the dispatch switch',()=>{
  const data=C.serialize(C.createGame());
  data.visited.push(8,9);data.checkpoint=9;data.flags.depotClear=true;
  delete data.oreElapsed;delete data.flags.oreDispatched;
  const s=C.restore(data);
  assert.equal(s.room,9);
  assert.equal(C.oreCart(s).moving,false);
  dispatchFrom(s,false);
});

test('the west service beacon recovers a rover on solid ground with an undocked carriage',()=>{
  const s=C.createGame();
  C.enterRoom(s,8,330);
  C.step(s,{});
  assert.equal(s.checkpoint,0,'entering from the east preserves the previous beacon');
  C.enterRoom(s,8,34);
  C.step(s,{});
  assert.equal(s.checkpoint,8);
  assert.ok(s.events.some(e=>e.type==='checkpoint'));
  const loaded=C.restore(C.serialize(s));
  assert.equal(loaded.room,8);
  assert.equal(loaded.p.x,34);
  C.step(loaded,{});
  assert.ok(loaded.p.grounded);
  assert.equal(loaded.p.y,C.GROUND_Y);
  assert.equal(hasBridge(loaded),false);
  assert.equal(C.entranceAt(loaded)?.label,'Dismount for dispatch');
  C.step(loaded,{interactPressed:true});
  assert.equal(loaded.mode,'pilot');
  assert.ok(on(loaded,gallery.steps[0]));
});
