'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('./core.js');
const use=s=>C.step(s,{interactPressed:true});

function park(s,room,cx,floor=C.FLOOR){
  C.enterRoom(s,room,cx-C.ROVER_W/2,floor-C.ROVER_H);
  C.step(s,{});
  assert.ok(s.p.grounded);
}
function check(s,action,to){
  const offer=C.entranceAt(s);
  assert.equal(offer?.action,action,C.NAMES[s.room]+' '+action);
  assert.equal(offer.to,to);
  assert.ok(!offer.label.includes('[E]'));
}

test('room guidance does not advertise entrances or devices from across the room',()=>{
  const s=C.createGame();
  for(const room of [1,4,6,7,9,10,13,19,20,21,22,25,28,29,31]){
    C.enterRoom(s,room,130,100);
    assert.equal(C.entranceAt(s),null,C.NAMES[room]);
    assert.doesNotMatch(s.message,/\[E\]/,C.NAMES[room]);
    assert.doesNotMatch(C.objective(s),/\[E\]/,C.NAMES[room]);
  }
  C.enterRoom(s,8,130,100,'pilot');
  assert.doesNotMatch(C.objective(s),/\[E\]|hatch/i,'no pilot hatch in Conveyor Gallery');
});

test('each pilot hatch works from either parking side and directly across its door',()=>{
  for(const [room,to] of [[1,6],[9,10],[20,21]]){
    for(const offset of [-35,0,35]){
      const s=C.createGame();s.flags.depotClear=true;
      park(s,room,C.exitPoint(room,to).x+offset);
      const parkedX=s.p.x;
      check(s,'dismount',to);use(s);
      assert.equal(s.mode,'pilot');
      check(s,'enter',to);use(s);
      assert.equal(s.room,to);
      check(s,'exit',room);use(s);
      assert.equal(s.room,room);
      check(s,'board',room);use(s);
      assert.equal(s.mode,'rover');
      assert.equal(s.p.x,parkedX);
    }
  }
});

test('walking to a hatch from a distant rover returns the pilot to that hatch',()=>{
  const s=C.createGame();s.flags.drained=s.flags.magnet=true;
  park(s,1,60);use(s);
  assert.equal(s.mode,'pilot');
  for(let i=0;i<200&&C.entranceAt(s)?.action!=='enter';i++)C.step(s,{right:true});
  check(s,'enter',6);const entered=s.p.x;use(s);check(s,'exit',1);use(s);
  assert.equal(s.mode,'pilot');
  assert.ok(Math.abs(s.p.x-entered)<2);
  assert.ok(s.p.x-s.parked.x>60);
});

test('sealed hatch and access interlock show their lock until the route opens',()=>{
  const s=C.createGame();
  park(s,9,C.exitPoint(9,10).x);
  check(s,'locked',10);use(s);
  assert.equal(s.mode,'rover');assert.equal(s.room,9);
  C.enterRoom(s,6,C.INNER_DOOR.x,C.INNER_DOOR.y,'vault');
  check(s,'locked',7);use(s);assert.equal(s.room,6);
  s.flags.accessClear=true;
  check(s,'enter',7);use(s);check(s,'exit',6);use(s);
  check(s,'enter',7);
});

test('spillway prompt requires its landing, and disembarks on a clear return landing',()=>{
  const s=C.createGame();s.flags.drained=s.flags.magnet=true;
  const point=C.exitPoint(29,22);
  park(s,29,328,154);
  assert.equal(C.entranceAt(s),null,'upper catwalk has no bulkhead');
  park(s,29,point.x);
  check(s,'spillway',22);
  const doorSnapshot=JSON.stringify(s);C.entranceAt(s);
  assert.equal(JSON.stringify(s),doorSnapshot);
  use(s);C.step(s,{});check(s,'spillway',29);
  use(s);C.step(s,{});check(s,'spillway',22);
  assert.ok(!C.solids(s).some(wall=>C.overlap(s.p,wall)));
  s.p.grounded=false;assert.equal(C.entranceAt(s),null);
});

test('each lift offers its actual destination only on the correct landing with power',()=>{
  for(const {a,b,kind,style} of C.ROOM_LINKS){
    if(style!=='lift'||kind==='drop')continue;
    for(const [from,to] of [[a,b],[b,a]]){
      const s=C.createGame(),point=C.exitPoint(from,to);
      // The unpowered east-end shutters physically stop the bumper before the plate.
      const cx=from===19?356-C.ROVER_W/2:from===25?350-C.ROVER_W/2:point.x;
      park(s,from,cx,from===4?96:C.FLOOR);
      check(s,'locked',to);use(s);assert.equal(s.room,from);
      Object.assign(s.flags,{magnet:true,drained:true,canopyRelay:true,yardPower:true});
      check(s,'lift',to);
      s.p.grounded=false;assert.equal(C.entranceAt(s),null);
      s.p.grounded=true;use(s);assert.equal(s.room,to);
      C.step(s,{});check(s,'lift',from);
    }
  }
});
