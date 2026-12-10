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
    yardPower:true, repeater:true, canopyRelay:true, bellWall:true, echoLens:true, oreDispatched:true
  });
  state.oreElapsed=core.ORE_GALLERY.travelTime;
  state.defeated.push(...core.CANOPY_RELAY_REQUIRED);
}

test('charted positions, travel directions and pilot interiors agree with every physical connection', () => {
  const occupied = new Set();
  assert.equal(core.WORLD_ROOMS.length, core.ROOM_COUNT);
  for (const [room, point] of core.WORLD_ROOMS.entries()) {
    const {x, y, zone, label, interiorOf} = point;
    assert.ok(Number.isInteger(x) && Number.isInteger(y) && zone && label, core.NAMES[room]);
    if (core.isInterior(room)) {
      const parent = core.WORLD_ROOMS[interiorOf];
      assert.ok(parent, `${core.NAMES[room]} needs a parent`);
      assert.deepEqual([x,y], [parent.x,parent.y], core.NAMES[room]);
    } else {
      assert.ok(!occupied.has(`${x},${y}`), `Two exterior rooms occupy ${x},${y}`);
      occupied.add(`${x},${y}`);
    }
  }
  for (const {a, b, oneWay} of core.ROOM_LINKS) {
    const source = core.WORLD_ROOMS[a];
    const dest = core.WORLD_ROOMS[b];
    const route = core.passage(a, b);
    const reverse = core.passage(b, a);
    const label = `${core.NAMES[a]} to ${core.NAMES[b]}`;
    if (!core.isInterior(a) && !core.isInterior(b)) {
      const dx = dest.x-source.x, dy = dest.y-source.y;
      if (route.style !== 'lift') assert.equal(Math.abs(dx)+Math.abs(dy), 1, label);
      assert.deepEqual([route.dx, route.dy], [Math.sign(dx), Math.sign(dy)], label);
    }
    if (oneWay) assert.equal(reverse, null, label);
    else assert.deepEqual([reverse.dx, reverse.dy], [-route.dx||0, -route.dy||0], label);
  }
  assert.equal(core.passage(1, 0), null, 'the Dock shaft is a drop');
  const reached = new Set([0]);
  for (const from of reached) {
    for (let to = 0; to < core.ROOM_COUNT; to++) {
      if (core.passage(from, to)) reached.add(to);
    }
  }
  assert.equal(reached.size, core.ROOM_COUNT, 'every campaign room is connected to the opening');
});

test('both long roads drive continuously through their new border rooms in each direction', () => {
  for (const route of [[0,30,26,27,28], [1,2,29,8,9,31,11]]) {
    const state = core.createGame();
    openRoutes(state);
    if (route[0] === 1) core.enterRoom(state, 1, 48, core.GROUND_Y);
    for (const leg of [route, route.slice().reverse()]) {
      for (let i = 1; i < leg.length; i++) {
        const from = leg[i-1], to = leg[i];
        const crossing = core.passage(from, to);
        assert.equal(crossing?.style, 'scroll', `${core.NAMES[from]} to ${core.NAMES[to]}`);
        const input = crossing.dx > 0 ? {right:true, fire:true} : {left:true, fire:true};
        driveUntil(state, s => s.room === to, s => {
          assert.equal(s.room, from);
          if ((from === 29 || from === 8) && s.p.grounded && Math.abs(s.p.vx) < .01) {
            return {...input, jumpPressed:true};
          }
          return input;
        }, 500);
      }
    }
    assert.equal(state.deaths, 0);
  }
});

test('a stock rover can jump onto the inspection bridge, trolley decks and root arch from either end', () => {
  for (const room of [14, 26, 29, 30]) {
    for (const dir of [1, -1]) {
      const state = core.createGame();
      const move = dir > 0 ? {right:true} : {left:true};
      core.enterRoom(state, room, dir > 0 ? 0 : core.W - core.ROVER_W, core.GROUND_Y);
      core.step(state, {});
      const decks = core.solids(state)
        .filter(b => !b.ceiling && (b.structure === 'deck' || b.structure === 'root' || b === core.SOUNDING.track))
        .sort((a,b) => dir * (a.x-b.x));
      assert.equal(decks.length, room === 30 ? 4 : 3);
      for (const deck of decks.slice(0,-1)) {
        const onDeck = p => p.grounded && p.y+p.h === deck.y && p.x+p.w > deck.x && p.x < deck.x+deck.w;
        driveUntil(state, s => onDeck(s.p), s => {
          const gap = dir > 0 ? deck.x-(s.p.x+s.p.w) : s.p.x-(deck.x+deck.w);
          return {...move, jumpPressed:s.p.grounded && gap >= 0 && gap < 18};
        });
        assert.equal(state.room, room);
      }
      assert.equal(state.deaths, 0);
    }
  }
});

test('the spillway can be driven underneath the bridge and climbed out of in both directions', () => {
  for (const dir of [1, -1]) {
    const state = core.createGame();
    const move = dir > 0 ? {right:true} : {left:true};
    core.enterRoom(state, 29, dir > 0 ? 0 : core.W-core.ROVER_W, core.GROUND_Y);
    driveUntil(state, s => s.p.grounded && s.p.y+s.p.h > core.FLOOR, () => move);
    driveUntil(state, s => s.p.vx === 0, () => move);
    core.step(state, {...move, jumpPressed:true});
    driveUntil(state, s => s.room !== 29, () => move);
    assert.equal(state.room, dir > 0 ? 8 : 2);
    assert.equal(state.deaths, 0);
  }
});

test('the switchyard entrance lintel stops a jump and the open dispatch apron allows full height', () => {
  function highestAt(x) {
    const state = core.createGame();
    core.enterRoom(state, 20, x, core.GROUND_Y);
    core.step(state, {});
    let apex = state.p.y;
    for (let i = 0; i < 65; i++) {
      core.step(state, {jumpPressed:i === 0});
      apex = Math.min(apex, state.p.y);
      assert.ok(!core.solids(state).some(b => core.overlap(state.p,b)));
    }
    assert.ok(state.p.grounded);
    return apex;
  }
  assert.equal(highestAt(51), 143);
  assert.ok(highestAt(235) < 132);
});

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

test('the opening dock drop lines up, secures the checkpoint and allows the pilot to reach the pump hatch', () => {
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

  // Continue the actual fall. Restoring the checkpoint or placing the rover
  // on the hatch floor directly would skip the roof clearance at the shelf.
  driveUntil(state, s => s.p.grounded, () => ({}));
  assert.equal(state.p.y+state.p.h, 82);
  driveUntil(state, s => s.p.grounded && s.p.y===core.GROUND_Y && s.p.x<143, s => ({
    left:s.p.x>136, right:s.p.x<131
  }));
  core.step(state, {interactPressed:true});
  assert.equal(state.mode, 'pilot');
  core.step(state, {interactPressed:true});
  assert.equal(state.room, 6);
  assert.equal(state.mode, 'vault');
  core.step(state, {interactPressed:true});
  assert.equal(state.room, 1);
  assert.equal(state.mode, 'pilot');
  core.step(state, {interactPressed:true});
  assert.equal(state.mode, 'rover');
  assert.equal(state.deaths, 0);
});

test('the flooded and bell-wall routes stay shut to a stock rover, then open for their own upgrades', () => {
  for (const [from, to, flag, input] of [[1, 2, 'drained', {right:true}], [27, 28, 'bellWall', {left:true}]]) {
    const state = core.createGame();
    core.enterRoom(state, from, 270, core.GROUND_Y);
    assert.equal(core.passageOpen(state, from, to), false);
    for (let i = 0; i < 180; i++) core.step(state, input);
    assert.equal(state.room, from);
    assert.ok(!state.visited.includes(to));
    state.flags[flag] = true;
    assert.equal(core.passageOpen(state, from, to), true);
    driveUntil(state, s => s.room === to, () => input);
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

test('the dock shaft and the two-way vertical transfers move the incoming view in the travel direction', () => {
  for (const [from, to, sign] of [[0,1,1], [2,3,-1], [3,2,1], [2,20,1], [4,14,-1], [25,31,-1], [19,12,1]]) {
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

test('the restored Drain lift arrives at the Magnetic Rise controls and can be ridden back down', () => {
  const state = core.createGame();
  state.flags.drained = state.flags.magnet = true;
  core.enterRoom(state, 2, core.DRAIN_LIFT.x - 65, core.GROUND_Y);
  driveUntil(state, s => core.near(s.p, core.DRAIN_LIFT, 8), () => ({right:true}));
  core.step(state, {interactPressed:true});
  assert.equal(state.room, 3);
  assert.ok(core.near(state.p, core.RISE_LIFT, 22));
  core.step(state, {});
  core.step(state, {interactPressed:true});
  assert.equal(state.room, 2);
  assert.equal(state.mode, 'rover');
  assert.ok(core.near(state.p, core.DRAIN_LIFT, 22));
  assert.ok(!core.solids(state).some(b => core.overlap(state.p, b)));
});

test('the lower and upper branches deliver the rover to their return controls', () => {
  // Gantry's Canopy platform is elevated. The other three docks are at track level.
  const trips = [
    {from:2, to:20, door:core.YARD.entry, floor:core.FLOOR, edge:'left'},
    {from:4, to:14, door:core.CANOPY_GATE, floor:96, edge:'left'},
    {from:31, to:25, door:core.YARD.returnGate, floor:core.FLOOR, edge:'right'},
    {from:12, to:19, door:core.CANOPY_MOSS_GATE, floor:core.FLOOR, edge:'right'}
  ];
  for (const {from, to, door, floor, edge} of trips) {
    const state = core.createGame();
    openRoutes(state);
    core.enterRoom(state, from, door.x+(door.w-core.ROVER_W)/2, floor-core.ROVER_H);
    core.step(state, {});
    core.step(state, {interactPressed:true});
    assert.equal(state.room, to, `${core.NAMES[from]} lift`);
    driveUntil(state, s => s.room === from, () => ({[edge]:true}));
    assert.ok(core.near(state.p, door, 32), `return to ${core.NAMES[from]}`);
    assert.ok(!core.solids(state).some(b => core.overlap(state.p, b)), core.NAMES[from]);
    assert.equal(state.deaths, 0);
  }
});

test('magnetic climbs can be driven from the foot of the wall and return to the upper lip', () => {
  for (const [from, to] of [[0,3], [3,4], [4,5], [11,12], [16,17]]) {
    const state = core.createGame();
    state.flags.drained = state.flags.magnet = true;
    // The Dock wall stands on the far side of the open drain shaft.
    core.enterRoom(state, from, from === 0 ? 281 : 24, core.GROUND_Y);
    driveUntil(state, s => s.room === to, () => ({right:true, up:true}), 450);
    driveUntil(state, s => s.room === from, () => ({left:true}));
    assert.ok(state.p.y < core.GROUND_Y, core.NAMES[from]);
    assert.ok(!core.solids(state).some(b => core.overlap(state.p, b)));
    assert.equal(state.deaths, 0);
  }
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

test('the viaduct can be climbed from the track to the sluice and descended back to the track', () => {
  const s=core.createGame();
  s.flags.magnet=s.flags.drained=true;
  core.enterRoom(s,22,69,core.GROUND_Y);
  const door=core.exitPoint(22,29);
  driveUntil(s, s=>s.p.grounded&&Math.abs(s.p.x+s.p.w/2-door.x)<6&&s.p.y<0, s=>({
    right:s.p.x+s.p.w/2<door.x, up:true,
    jumpPressed:s.p.grounded&&s.p.y>110&&s.p.x>89&&s.p.x<140
  }),440);
  const camera=navigation.cameraFrame(core,s);
  assert.deepEqual(camera.rooms,[{room:22,x:0}]);
  core.step(s,{interactPressed:true});
  assert.equal(s.room,29);
  core.step(s,{});
  core.step(s,{interactPressed:true});
  assert.equal(s.room,22);
  assert.ok(s.p.y<0);
  driveUntil(s,s=>s.p.grounded&&s.p.y===core.GROUND_Y,s=>({left:s.p.x>85}));
  assert.equal(s.room,22);
  assert.equal(s.deaths,0);
});

test('an idle rover travels with a conveyor and can drive against it', () => {
  const s=core.createGame();
  core.enterRoom(s,8,26,core.FLOOR-core.ROVER_H);
  core.step(s,{});
  const start=s.p.x;
  for(let i=0;i<60;i++)core.step(s,{});
  assert.ok(Math.abs(s.p.x-start-16)<.1);
  driveUntil(s,s=>s.p.x<start,()=>({left:true}));
});
