'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('./core.js');
const sprites=require('./sprites.js');

test('moving the camera or a lift under a stationary rover does not spin its wheels',()=>{
  const state=core.createGame(),wheelTravel=35;
  const pose=x=>sprites.rigState({...state.p,x},{wheelTravel}).wheels.map(wheel=>wheel.angle);
  assert.deepEqual(pose(283),pose(14));
});

test('indoor backpedalling reverses the walking cycle with the sidearm held forward',()=>{
  const pilot={aimX:1,aimY:0,vx:-75,vy:0};
  for(const [strideTravel,frame] of [[0,0],[-3,7],[-6,6],[-9,5]]){
    assert.deepEqual(sprites.pilotAnimation(pilot,{vault:true,recoil:.04,strideTravel}),{key:'runShot',frame});
  }
});

test('a west-facing rover keeps its heading when the pilot steps out and boards again',()=>{
  const state=core.createGame();
  core.enterRoom(state,30,24,core.GROUND_Y);
  core.step(state,{left:true});
  assert.equal(state.p.face,-1);
  core.step(state,{interactPressed:true});
  assert.equal(state.mode,'pilot');
  assert.equal(state.parked.face,-1);
  core.step(state,{interactPressed:true});
  assert.equal(state.mode,'rover');
  assert.equal(state.p.face,-1);
  assert.equal(core.muzzle(state).dx,-1);
});
