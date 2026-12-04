'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('./core.js');

test('a cannon shot reaches a patrol across the west seam before the rover crosses',()=>{
  const state=game.createGame();
  game.enterRoom(state,15,35,game.GROUND_Y);
  state.p.face=state.p.aimX=-1;
  const events=[];
  for(let frame=0;frame<58;frame++){
    game.step(state,{fire:frame===0});
    events.push(...state.events);
  }
  assert.equal(state.room,15);
  assert.equal(state.visited.includes(14),false);
  assert.ok(state.defeated.includes('canopy-beetle'));
  const hit=events.find(e=>e.type==='hit');
  assert.ok(hit.x<0 && hit.dx===-1);
  const landing=game.previewRoom(state,14);
  assert.equal(landing.enemies.some(e=>e.id==='canopy-beetle'),false);
  assert.equal(landing.pickups[0].room,14);
});

test('a shell fired east keeps its position, speed and life when the rover follows',()=>{
  const state=game.createGame();
  game.enterRoom(state,26,game.W-60,game.GROUND_Y);
  game.step(state,{fire:true,right:true});
  const [shell]=state.shots;
  assert.ok(shell);
  let expected=shell.x,clock=shell.life;
  for(let frame=0;frame<32;frame++){
    game.step(state,{right:true});
    expected+=shell.vx/60;clock-=1/60;
    const cut=game.previewRoom(state,26),foundry=game.previewRoom(state,27);
    const owner=cut.shots.includes(shell)?26:27;
    assert.ok(game.previewRoom(state,owner).shots.includes(shell));
    assert.ok(Math.abs(shell.x+(owner===27?game.W:0)-expected)<1e-7);
    assert.ok(Math.abs(shell.life-clock)<1e-7);
    assert.equal(Number(cut.shots.includes(shell))+Number(foundry.shots.includes(shell)),1);
  }
  assert.equal(state.room,27);
});

test('an enemy round catches the rover from the preceding room and recovers at its real beacon',()=>{
  const state=game.createGame();
  game.enterRoom(state,26,game.W-26,game.GROUND_Y);
  state.p.vx=105;state.hp.rover=1;
  const bolt={x:game.W-46,y:game.FLOOR-10,w:5,h:5,vx:180,vy:0,life:2,enemy:true};
  state.shots=[bolt];
  for(let frame=0;frame<60&&!state.deaths;frame++)game.step(state,{right:true});
  assert.ok(state.visited.includes(27));
  assert.equal(state.deaths,1);
  assert.equal(state.room,state.checkpoint);
  assert.equal(state.room,26);
  assert.equal(state.hp.rover,game.maxHealth(state));
});
