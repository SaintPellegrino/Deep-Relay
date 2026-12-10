'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const music=require('./music.js');

test('every campaign arrangement fits its meter, timeline and live source budget',()=>{
  for(const scene of Object.keys(music.TEMPOS)){
    const track=music.score(scene);
    assert.equal(track.sections.reduce((n,section)=>n+section.bars,0),track.bars,scene);
    assert.equal(track.duration,track.beats*60/track.tempo,scene);
    assert(track.voiceBudget.maxSimultaneousNoteEvents<=music.MAX_VOICES,scene);
    assert(track.voiceBudget.maxSimultaneousSourceCost<=music.MAX_SOURCE_COST,scene);
    let previous=-1;
    for(const event of track.performance){
      assert(music.PROFILES[event.instrument],scene);
      assert(event.beat>=previous&&event.beat<track.beats,scene);
      assert(event.length>0&&event.gain>0&&event.gain<=1,scene);
      assert(event.note===null||Number.isFinite(event.note),scene);
      previous=event.beat;
    }
  }
});

test('the freight break, pilot rooms and battle have distinct rhythmic arrangements',()=>{
  const depot=music.score('depot'),interior=music.score('interior'),boss=music.score('boss');
  const bridge=depot.sections.find(section=>section.id==='suspended-load');
  const inBridge=e=>e.beat>=bridge.startBar*depot.beatsPerBar&&e.beat<(bridge.startBar+bridge.bars)*depot.beatsPerBar;
  assert(depot.events.some(e=>!inBridge(e)&&e.instrument==='snare'));
  assert(!depot.events.some(e=>inBridge(e)&&(e.instrument==='snare'||e.instrument==='kick')));
  assert(depot.events.some(e=>inBridge(e)&&e.instrument==='pipe'));
  assert(interior.events.every(e=>!['snare','kick','hat','tom'].includes(e.instrument)));
  assert(boss.events.some(e=>e.instrument==='snare'));
  assert(music.score('pumpworks').beatsPerBar!==depot.beatsPerBar);
});

test('the glasshouse trades the melody with its bass and plays its arrival outside the loop',()=>{
  const track=music.score('glasshouse');
  const middle=track.sections[2].startBar*track.beatsPerBar;
  const reprise=track.sections[3].startBar*track.beatsPerBar;
  const phraseAt=offset=>track.events.filter(e=>e.role==='high panes'&&e.beat>=offset&&e.beat<offset+5)
    .map(e=>[e.beat-offset,e.note,e.length]);
  assert.deepEqual(phraseAt(0),phraseAt(reprise));
  assert.equal(phraseAt(middle).length,0);
  assert(track.events.filter(e=>e.instrument==='woodbass'&&e.beat>=middle&&e.beat<middle+5).length>=4);
  assert.equal(track.arrivalEvents.length,2);
  assert(track.arrivalEvents.every(e=>e.beat+e.length<1&&e.instrument==='glass'));
  assert(!track.performance.some(e=>e.role==='first light'));
});
