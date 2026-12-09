'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('./core.js');

function travel(state,input,reached){
  for(let frame=0;frame<500&&!reached();frame++)C.step(state,input);
  assert.ok(reached(),C.NAMES[state.room]+' at '+[state.p.x,state.p.y]);
}

test('the starter crate is a springboard onto the suspended Dock gangway and across the open shaft',()=>{
  const s=C.createGame(),right={right:true,fire:true};
  travel(s,right,()=>s.p.x>=90);
  C.step(s,{...right,jumpPressed:true});
  travel(s,right,()=>s.p.grounded&&s.p.y+s.p.h===160&&s.p.x>=138);
  C.step(s,{...right,jumpPressed:true});
  travel(s,right,()=>s.p.grounded&&s.p.y+s.p.h===C.DOCK_GANGWAY.y);
  travel(s,right,()=>s.p.x>=211);
  C.step(s,{...right,jumpPressed:true});
  travel(s,right,()=>s.p.grounded&&s.p.y===C.GROUND_Y&&s.p.x>=276);
  assert.equal(s.room,0);assert.equal(s.flags.magnet,false);assert.equal(s.deaths,0);
});

test('Glassroot can be jumped cleanly or crossed by landing on the exposed root below either bank',()=>{
  for(const dir of [-1,1]){
    const move=dir>0?{right:true}:{left:true};
    for(const jump of [false,true]){
      const s=C.createGame();
      C.enterRoom(s,17,dir>0?90:264,C.GROUND_Y);
      travel(s,move,()=>dir>0?s.p.x>=150:s.p.x<=206);
      if(jump)C.step(s,{...move,jumpPressed:true});
      else{
        travel(s,move,()=>s.p.grounded&&s.p.y+s.p.h>C.FLOOR);
        travel(s,move,()=>s.p.vx===0&&s.p.grounded);
        C.step(s,{...move,jumpPressed:true});
      }
      travel(s,move,()=>s.p.grounded&&s.p.y===C.GROUND_Y&&(dir>0?s.p.x>=235:s.p.x<120));
      assert.equal(s.deaths,0);assert.equal(s.room,17);
    }
  }
});

test('the pilot can restart both pumps from the center aisle and return by the outer passage',()=>{
  const s=C.createGame();
  s.flags.accessClear=true;
  C.enterRoom(s,6,C.INNER_DOOR.x,C.INNER_DOOR.y,'vault');
  C.step(s,{interactPressed:true});
  assert.equal(s.room,7);
  travel(s,{right:true},()=>s.p.x>=170);
  travel(s,{up:true},()=>s.p.y<=57);
  travel(s,{right:true},()=>C.near(s.p,C.CONSOLE,16));
  C.step(s,{interactPressed:true});
  assert.ok(s.flags.drained&&s.flags.magnet);
  travel(s,{left:true},()=>s.p.x<=40);
  travel(s,{down:true},()=>C.near(s.p,C.DOOR,15));
  C.step(s,{interactPressed:true});
  assert.equal(s.room,6);
});
