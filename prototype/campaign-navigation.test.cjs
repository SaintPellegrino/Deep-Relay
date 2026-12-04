'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const core = require('./core.js');
const navigation = require('./navigation.js');

function driveUntil(state, destination, getInput, limit = 300) {
  for (let frame = 0; frame < limit; frame++) {
    if (destination(state)) return;
    core.step(state, getInput(state));
  }
  assert.fail(`Route stopped in ${core.NAMES[state.room]} at (${state.p.x}, ${state.p.y})`);
}

function openRoutes(state) {
  Object.assign(state.flags, {
    drained:true, magnet:true, accessClear:true, depotClear:true, yardCoupler:true,
    yardPower:true, repeater:true, canopyRelay:true, bellWall:true, echoLens:true
  });
  state.defeated.push(...core.CANOPY_RELAY_REQUIRED);
}

test('each open scrolling seam preserves airborne position, velocity and camera framing in both directions', () => {
  for (const strip of core.ROUTE_STRIPS) {
    for (let index = 1; index < strip.length; index++) {
      for (const direction of [1, -1]) {
        const [from, to] = direction > 0 ? strip.slice(index - 1, index + 1) : [strip[index], strip[index - 1]];
        const state = core.createGame();
        openRoutes(state);
        const edge = (direction > 0 ? core.W : 0) - core.ROVER_W / 2;
        core.enterRoom(state, from, edge - direction, core.GROUND_Y - 30);
        state.p.vx = direction * 105;
        state.p.vy = -90;
        const before = {...state.p};
        const cameraBefore = navigation.cameraFrame(core, state);
        const label = `${core.NAMES[from]} to ${core.NAMES[to]}`;
        assert.deepEqual(new Set(cameraBefore.rooms.map(r => r.room)), new Set([from, to]), `${label}: both sides visible`);

        core.step(state, direction > 0 ? {right:true} : {left:true});

        assert.equal(state.room, to, label);
        assert.equal(state.p.face, direction, label);
        assert.equal(state.p.vx, before.vx, label);
        assert.ok(state.p.vy < 0 && Math.abs(state.p.y - before.y) < 3, `${label}: jump arc`);
        assert.ok(Math.abs(state.p.x + direction * core.W - before.x - before.vx / 60) < 0.001, `${label}: world position`);
        const cameraAfter = navigation.cameraFrame(core, state);
        const screenBefore = before.x - cameraBefore.x;
        const screenAfter = state.p.x - cameraAfter.x;
        assert.ok(Math.abs(screenAfter - screenBefore) <= 3, `${label}: camera jumped`);
        assert.ok(state.events.some(e => e.type === 'room' && e.room === to), `${label}: room entered`);
      }
    }
  }
});

test('the opening dock drop keeps the rover under its shaft and secures the lower checkpoint', () => {
  const state = core.createGame();
  let jumped = false;
  let takeoffX;
  let shaftScreenX;
  driveUntil(state, s => s.room === 1, s => {
    const jump = !jumped && s.p.x >= 90;
    jumped ||= jump;
    takeoffX = s.p.x;
    shaftScreenX = s.p.x - navigation.cameraFrame(core, s).x;
    return {right:s.p.x < 227, jumpPressed:jump, fire:true};
  });
  assert.ok(Math.abs(state.p.x - takeoffX) < core.ROVER_W / 2);
  assert.ok(Math.abs(state.p.x - navigation.cameraFrame(core, state).x - shaftScreenX) < 2);
  assert.equal(state.checkpoint, 1);
  assert.equal(state.flags.drained, false);
  assert.ok(core.passage(0, 1).dy > 0);
  const saved = core.serialize(state);
  const restored = core.restore(JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.room, 1);
  assert.deepEqual(restored.visited, [0, 1]);
  assert.equal(restored.mode, 'rover');
});

test('the flooded and bell-wall routes stay shut to a stock rover, then open for their own upgrades', () => {
  for (const [from, to, flag] of [[1, 2, 'drained'], [27, 28, 'bellWall']]) {
    const state = core.createGame();
    core.enterRoom(state, from, 270, core.GROUND_Y);
    assert.equal(core.passageOpen(state, from, to), false);
    for (let i = 0; i < 150; i++) core.step(state, {right:true});
    assert.equal(state.room, from);
    assert.ok(!state.visited.includes(to));
    state.flags[flag] = true;
    assert.equal(core.passageOpen(state, from, to), true);
    driveUntil(state, s => s.room === to, () => ({right:true}));
  }
});

test('seeing the next room leaves its beacon and discovery for the actual crossing', () => {
  const state = core.createGame();
  openRoutes(state);
  core.enterRoom(state, 23, core.W - 65, core.GROUND_Y);
  const progress = core.serialize(state);
  const events = state.events.slice();
  const preview = core.previewRoom(state, 24);
  assert.equal(preview.room, 24);
  assert.deepEqual(core.serialize(state), progress);
  assert.deepEqual(state.events, events);
  assert.ok(!state.visited.includes(24));

  driveUntil(state, s => s.room === 24, () => ({right:true}));
  assert.equal(state.checkpoint, 24);
  assert.ok(state.visited.includes(24));
  core.step(state, {recoverPressed:true});
  assert.equal(state.room, 24);
  assert.ok(!core.solids(state).some(wall => core.overlap(state.p, wall)));
  assert.equal(state.flags.yardCoupler, true);
});

test('a visible viaduct patrol keeps moving before and after the rover crosses its seam', () => {
  const state = core.createGame();
  core.enterRoom(state, 20, core.W - core.ROVER_W / 2 - 2, core.GROUND_Y);
  const patrol = () => core.previewRoom(state, 22).enemies.find(e => e.id === 'viaduct-beetle');
  driveUntil(state, () => patrol().x < 180, () => ({}), 450);
  const layer = navigation.cameraFrame(core, state).rooms.find(r => r.room === 22);
  assert.ok(layer.x + patrol().x < core.W);
  assert.ok(!state.visited.includes(22));
  let previousX;
  driveUntil(state, s => s.room === 22, () => {
    previousX = patrol().x;
    return {right:true};
  });
  assert.ok(Math.abs(patrol().x - previousX) < 1);
  const crossingX = patrol().x;
  core.step(state, {right:true});
  assert.notEqual(patrol().x, crossingX);
});

test('the pilot enters and exits the same hatch and can immediately board the parked rover', () => {
  const state = core.createGame();
  core.enterRoom(state, 1, core.HATCH.x - core.ROVER_W, core.GROUND_Y);
  core.step(state, {});
  const parkedX = state.p.x;
  const interact = () => core.step(state, {interactPressed:true});
  interact();
  assert.equal(state.mode, 'pilot');
  interact();
  assert.equal(state.mode, 'vault');
  assert.equal(state.room, 6);
  assert.equal(core.passage(1, 6).style, 'hatch');
  interact();
  assert.equal(state.room, 1);
  assert.equal(state.mode, 'pilot');
  interact();
  assert.equal(state.mode, 'rover');
  assert.equal(state.p.x, parkedX);
  assert.equal(state.parked, null);
});

test('the dock shaft and its return lift move the incoming view in opposite directions', () => {
  for (const [from, to, sign] of [[0, 1, 1], [2, 0, -1]]) {
    const route = core.passage(from, to);
    const start = navigation.transitionFrame(route, 0, false);
    const middle = navigation.transitionFrame(route, .5, false);
    const end = navigation.transitionFrame(route, 1, false);
    assert.equal(Math.abs(start.departing.y), 0);
    assert.equal(Math.abs(end.arriving.y), 0);
    assert.equal(Math.sign(middle.arriving.y), sign);
    assert.equal(Math.sign(middle.departing.y), -sign);
    assert.equal(Math.abs(middle.arriving.y - middle.departing.y), navigation.viewport.height);
    for (const frame of [start, middle, end]) {
      assert.equal(Math.abs(frame.arriving.x), 0);
      assert.equal(Math.abs(frame.departing.x), 0);
    }
    const reduced = navigation.transitionFrame(route, .5, true);
    assert.equal(reduced.arriving.y, 0);
    assert.equal(reduced.departing.y, 0);
    assert.ok(reduced.departing.opacity > 0 && reduced.departing.opacity < 1);
  }
});

test('the restored drain lift returns to its dock landing and can be ridden back down', () => {
  const state = core.createGame();
  state.flags.drained = state.flags.magnet = true;
  core.enterRoom(state, 2, core.W - core.ROVER_W - 12, core.GROUND_Y);
  driveUntil(state, s => s.room === 0, () => ({right:true}));
  assert.ok(core.near(state.p, core.DRAIN_LIFT, 22));
  core.step(state, {});
  assert.ok(state.p.grounded);
  core.step(state, {interactPressed:true});
  assert.equal(state.room, 2);
  assert.equal(state.mode, 'rover');
  assert.ok(state.p.x > core.W * .8);
  assert.equal(state.p.face, -1);
  driveUntil(state, s => s.p.x < core.W * .75, () => ({left:true}));
  assert.equal(state.room, 2);
});

test('an earlier v2 checkpoint can resume the pump route without navigation or optional-upgrade fields', () => {
  const state = core.restore({
    version:2, checkpoint:1, visited:[0, 1, 6, 7],
    flags:{magnet:true, drained:true, boss:false, chassis:false, accessClear:true}
  });
  assert.ok(state);
  assert.equal(state.room, 1);
  assert.equal(state.flags.echoLens, false);
  assert.equal(state.flags.magnet, true);
  assert.deepEqual(state.visited, [0, 1, 6, 7]);
  driveUntil(state, s => s.room === 2, () => ({right:true, fire:true}));
  assert.ok(state.visited.includes(2));
  assert.ok(navigation.cameraFrame(core, state).rooms.some(layer => layer.room === 1));
});
