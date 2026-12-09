/* Convert room-local physics coordinates to a single travelling camera. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DeepRelayNavigation = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const viewport = {top:25, height:176};
  const halfPixel = value => Math.round(value * 2) / 2;

  function cameraFrame(core, state) {
    const strip = core.ROUTE_STRIPS.find(rooms => rooms.includes(state.room));
    if (!strip) return {x:0, rooms:[{room:state.room, x:0}]};
    const width = core.W;
    const index = strip.indexOf(state.room);
    const center = index * width + state.p.x + state.p.w / 2;
    let offset = center - width / 2;
    if (strip[0] === 1 && center < 1.5 * width) {
      // Keep the landing and both sides of the Dock shaft at the same screen x
      // during the drop. Recover standard framing by the middle of Drain Channel.
      const shaftEdge = core.exitPoint(0, 1).x + core.ROVER_W / 2 + 4;
      offset = (center - shaftEdge) * width / (1.5 * width - shaftEdge);
    }
    // The Viaduct track continues horizontally below its spillway. Follow
    // the pier into its own chamber as the player climbs above that track.
    if (state.room === 22 && state.p.y < 64) {
      const climb = Math.min(1,(64-state.p.y)/72);
      offset += (index * width - offset) * climb * climb * (3-2*climb);
    }
    const left = halfPixel(Math.max(0, Math.min((strip.length - 1) * width, offset)));
    const first = Math.floor(left / width);
    const rooms = [{room:strip[first], x:first * width - left}];
    if (rooms[0].x < 0) rooms.push({room:strip[first + 1], x:rooms[0].x + width});
    return {x:left - index * width, rooms};
  }

  function transitionDuration(passage, reducedMotion) {
    if (reducedMotion) return .18;
    if (passage.style === 'lift') return .58;
    if (passage.style === 'hatch') return .36;
    return .46;
  }

  function transitionFrame(passage, progress, reducedMotion) {
    const t = Math.max(0, Math.min(1, progress));
    const travel = t * t * (3 - 2 * t);
    // A hatch changes perspective. Keep both views registered while the outside dissolves.
    if (reducedMotion || passage.style === 'hatch') {
      return {departing:{x:0, y:0, opacity:1-travel}, arriving:{x:0, y:0, opacity:1}};
    }
    const x = passage.dx * 384, y = passage.dy * viewport.height;
    const shiftX = halfPixel(-x * travel), shiftY = halfPixel(-y * travel);
    return {departing:{x:shiftX, y:shiftY, opacity:1}, arriving:{x:x+shiftX, y:y+shiftY, opacity:1}};
  }
  return {cameraFrame, transitionDuration, transitionFrame, viewport};
});
