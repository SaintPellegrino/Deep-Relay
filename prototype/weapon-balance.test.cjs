'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('./core.js');

function fire(mode,charged,upgraded=false){
  const state=core.createGame();
  core.enterRoom(state,mode==='vault'?7:4,40,mode==='vault'?140:core.FLOOR-24,mode);
  state.enemies=[];
  state.flags.pulseCoil=upgraded;
  state.flags.cooling=upgraded;
  if(charged){
    for(let i=0;i<42;i++)core.step(state,{charge:true});
    core.step(state,{});
  }else core.step(state,{fire:true});
  const [shot]=state.shots;
  assert.ok(shot,'round left the muzzle');
  assert.equal(state.events.find(e=>e.type===(charged?'charge-shot':'shot')).pilot,mode!=='rover');
  return {state,shot};
}

test('the pilot sidearm cycles faster and hits more lightly than the rover cannon',()=>{
  for(const upgraded of [false,true]){
    for(const charged of [false,true]){
      const cannon=fire('rover',charged,upgraded);
      assert.equal(cannon.shot.damage,charged?(upgraded?4:3):2);
      assert.equal(cannon.shot.shockwave,charged&&upgraded);
      for(const mode of ['pilot','vault']){
        const pistol=fire(mode,charged,upgraded);
        assert.equal(pistol.shot.damage,charged?2:1);
        assert.equal(pistol.shot.shockwave,false);
        assert.ok(pistol.shot.w<cannon.shot.w && pistol.shot.h<cannon.shot.h);
        if(!charged)assert.ok(pistol.state.shootCooldown<cannon.state.shootCooldown);
      }
    }
  }
});

test('held and rapidly tapped cannon fire respect the reload and sustained damage budget',()=>{
  for(const cooling of [false,true]){
    for(const tapped of [false,true]){
      const state=core.createGame();
      core.enterRoom(state,28,180,core.GROUND_Y);
      state.flags.cooling=cooling;
      const target={kind:'target',x:260,y:143,w:20,h:36,hp:1000,t:0};
      state.enemies=[target];
      let shots=0;
      for(let frame=0;frame<600;frame++){
        core.step(state,{fire:!tapped||frame%2===0});
        shots+=state.events.filter(e=>e.type==='shot').length;
      }
      // Allow rounds still in flight at the end of the ten-second sample to land.
      for(let frame=0;frame<60;frame++)core.step(state,{});
      assert.equal(shots,cooling?30:25);
      assert.equal(1000-target.hp,shots*2);
    }
  }
});

test('the reloading cannon can still record a three-shot phrase on the Dock receiver',()=>{
  const state=core.createGame();
  state.flags.magnet=state.flags.drained=true;
  for(let frame=0;frame<360;frame++){
    core.step(state,{fire:frame===0||frame===26||frame===62});
  }
  assert.equal(state.flags.dockAnswered,true);
  assert.deepEqual(state.signalRhythm,[0,.433,1.033]);
});

test('real hits use launch damage and preserve the shooter through a boarding change',()=>{
  for(const mode of ['pilot','rover']){
    const {state,shot}=fire(mode,true,true);
    const target={id:'target',kind:'target',x:shot.x+30,y:shot.y-2,w:10,h:12,hp:8,t:0};
    const nearby={...target,id:'nearby',y:target.y-14};
    state.enemies=[target,nearby];
    if(mode==='pilot')state.parked={x:state.p.x-6,y:core.GROUND_Y,w:core.ROVER_W,h:core.ROVER_H};
    core.step(state,{interactPressed:true});
    assert.equal(state.mode,mode==='rover'?'pilot':'rover');
    for(let i=0;i<30&&target.hp===8;i++)core.step(state,{});
    assert.equal(target.hp,8-shot.damage);
    assert.equal(nearby.hp,mode==='rover'?6:8);
    const contact=state.events.find(e=>e.type==='hit'&&!e.splash);
    assert.equal(contact.pilot,mode==='pilot');
    assert.equal(state.events.some(e=>e.type==='shockwave'),mode==='rover');
  }
});

test('a ceiling clamp opens its shutter after two upward cannon hits',()=>{
  const state=core.createGame();
  core.enterRoom(state,15,168,core.GROUND_Y);
  let hits=0;
  for(let i=0;i<120 && !state.defeated.includes('lantern-turret');i++){
    core.step(state,{up:true,fire:true});
    hits+=state.events.filter(e=>e.type==='hit'&&e.dy===-1&&e.damage===2).length;
  }
  assert.equal(hits,2);
  assert.ok(state.defeated.includes('lantern-turret'));
  assert.ok(!core.solids(state).some(b=>b.x===336&&b.h===88));
});

test('only an upgraded charged cannon shell bursts against scenery',()=>{
  for(const mode of ['rover','pilot']){
    for(const upgraded of [false,true]){
      const state=core.createGame();
      core.enterRoom(state,0,53,core.FLOOR-(mode==='rover'?core.ROVER_H:16),mode);
      state.flags.pulseCoil=upgraded;
      for(let i=0;i<42;i++)core.step(state,{charge:true});
      const contacts=[];
      for(let i=0;i<60;i++){core.step(state,{});contacts.push(...state.events);}
      assert.equal(contacts.filter(e=>e.type==='impact'&&e.material==='masonry'&&e.pilot===(mode==='pilot')).length,1);
      assert.equal(contacts.filter(e=>e.type==='shockwave').length,mode==='rover'&&upgraded?1:0);
    }
  }
});
