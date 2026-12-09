'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const FX = require('./weaponfx.js');

function flight(fx, flags = {}, vx = 210, vy = 0, frames = 9) {
  const dt = 1 / 60;
  const shot = {x: 30, y: 70, w: 4, h: 4, vx, vy, ...flags};
  for (let i = 0; i < frames; i++) {
    shot.x += vx * dt;
    shot.y += vy * dt;
    const before = {...shot};
    fx.update(dt, false, [shot]);
    assert.deepEqual(shot, before);
  }
  return shot;
}

test('each projectile leaves its own trail along the simulated direction', () => {
  const cases = [
    [{pilot: true}, 'pistol'], [{pilot: true, charged: true}, 'pistolCharge'],
    [{}, 'cannon'], [{charged: true}, 'charge'], [{enemy: true}, 'dart'],
    [{enemy: true, conductive: true}, 'conductive'], [{enemy: true, arc: true}, 'arc']
  ];
  for (const [flags, kind] of cases) {
    for (const [vx, vy] of [[210, 0], [0, -210], [-150, 150]]) {
      const fx = FX.create();
      const shot = flight(fx, flags, vx, vy);
      const wake = fx.snapshot.trails;
      assert.ok(wake.length > 0, kind);
      for (const p of wake) {
        assert.equal(p.kind, kind);
        // Project onto the firing vector. Motes never lead the damaging head.
        assert.ok((p.x - shot.x - 2) * vx + (p.y - shot.y - 2) * vy <= .01);
      }
    }
  }
  const pistol = FX.create(), cannon = FX.create();
  flight(pistol, {pilot: true});
  flight(cannon);
  assert.ok(cannon.diagnostics.trails > pistol.diagnostics.trails);
});

test('a wake survives impact, expires, remains bounded, and does not advance while paused', () => {
  const fx = FX.create();
  const shot = flight(fx, {charged: true});
  const last = fx.snapshot.trails;
  fx.update(.1, true, [shot]);
  assert.deepEqual(fx.snapshot.trails, last);
  fx.update(1 / 60, false, []);
  assert.ok(fx.diagnostics.trails > 0);
  fx.update(.1); fx.update(.1);
  assert.equal(fx.diagnostics.trails, 0);

  const volley = Array.from({length: 200}, () => ({...shot}));
  fx.update(.1, false, volley);
  assert.equal(fx.diagnostics.trails, FX.LIMITS.trails);
  fx.emit({type: 'room'});
  assert.equal(fx.diagnostics.trails, 0);
});

test('muzzle flashes and armor strikes reflect weapon weight; jelly and machinery break differently', () => {
  const fx = FX.create();
  const effect = data => {
    fx.clear(); fx.emit({x: 50, y: 50, ...data}); return fx.snapshot;
  };
  for (const type of ['shot', 'charge-shot', 'hit', 'impact']) {
    const pistol = effect({type, pilot: true, material: 'metal'});
    const tank = effect({type, pilot: false, material: 'metal'});
    assert.ok(pistol.flashes[0].w < tank.flashes[0].w);
    assert.ok(pistol.particles.length < tank.particles.length);
  }
  const organic = effect({type: 'destroy', material: 'organic'}).particles;
  assert.ok(organic.some(p => p.kind === 'droplet'));
  assert.ok(!organic.some(p => p.kind === 'smoke'));
  const metal = effect({type: 'destroy', material: 'metal'}).particles;
  assert.ok(metal.some(p => p.kind === 'smoke'));
  const electric = effect({type: 'impact', material: 'metal', arc: true}).particles;
  assert.ok(electric.some(p => p.kind === 'ion'));
});

test('barrel smoke vents to both sides and impact debris reflects off the struck surface', () => {
  const fx = FX.create();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) {
    fx.clear();
    fx.emit({type: 'shot', x: 50, y: 50, dx, dy});
    const vent = fx.snapshot.particles.filter(p => p.kind === 'gas');
    const lateral = vent.map(p => dx * p.vy - dy * p.vx);
    assert.ok(lateral.some(n => n > 0) && lateral.some(n => n < 0));
    for (const [material, kind] of [['metal', 'shaving'], ['masonry', 'grit']]) {
      fx.clear(); fx.emit({type: 'impact', x: 50, y: 50, dx, dy, material});
      const pieces = fx.snapshot.particles.filter(p => p.kind === kind);
      assert.ok(pieces.length > 0);
      assert.ok(pieces.every(p => p.vx * dx + p.vy * dy < 0));
    }
  }
  fx.clear(); fx.emit({type: 'shot', pilot: true});
  assert.ok(!fx.snapshot.particles.some(p => p.kind === 'gas'));
});
