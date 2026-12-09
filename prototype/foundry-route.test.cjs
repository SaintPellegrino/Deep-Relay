'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./core.js');

test('a stock rover can drive west from Dock, breach the Foundry, fit the lens and drive home', () => {
  const state = core.createGame(), crossings = [], events = [];
  const step = input => {
    const room = state.room;
    core.step(state, input);
    if (room !== state.room) crossings.push(state.room);
    events.push(...state.events);
  };
  const drive = (input, reached) => {
    for (let frame = 0; frame < 1600 && !reached(); frame++) step(input);
    assert.ok(reached(), `Stopped at ${core.NAMES[state.room]} x=${state.p.x}`);
  };

  drive({left:true}, () => state.room === 27 && state.p.x < 324);
  assert.equal(core.passageOpen(state, 27, 28), false);
  step({fire:true});
  drive({}, () => state.flags.bellWall);
  assert.ok(events.some(e => e.type === 'bell-ring'));
  assert.ok(events.some(e => e.type === 'bell-lock' && e.dir === -1));
  assert.ok(events.some(e => e.type === 'bell-break'));
  drive({left:true}, () => state.room === 28 && core.near(state.p, core.SOUNDING.lens, 22));
  step({interactPressed:true});
  assert.equal(state.flags.echoLens, true);

  drive({right:true}, () => state.room === 0 && state.p.x > 45);
  assert.deepEqual(crossings, [30, 26, 27, 28, 27, 26, 30, 0]);
  assert.equal(state.deaths, 0);
  assert.equal(state.flags.drained, false);
  assert.equal(state.mode, 'rover');
  const restored = core.restore(core.serialize(state));
  assert.equal(restored.flags.bellWall, true);
  assert.equal(restored.flags.echoLens, true);
});
