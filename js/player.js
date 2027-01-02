// Where the cube is in its moves, and getting it from one place to another. It changes
// three fields of the page's state and nothing else:
//   pos      moves made
//   anim     the turn in flight, { i (which move), dir (1 or -1), t, rise }, or null
//   playing  is it playing by itself?
// changed() is called when the page must be rendered again, draw() for a frame of a turn.
import { turnTimes, turnAt, still, dwellMs } from "./timing.js";

export function createPlayer(s, { changed, draw }) {
  let raf = 0, timer = 0;
  const halt = () => { cancelAnimationFrame(raf); clearTimeout(timer); };

  /** Turn one move, forwards or back, then done(). */
  function turn(dir, done) {
    const i = dir > 0 ? s.pos : s.pos - 1, times = turnTimes(s.run.moves[i].q === 2);
    if (still()) { s.pos += dir; s.anim = null; changed(); done?.(); return; }
    s.anim = { i, dir, t: dir > 0 ? 0 : 1, rise: 0 };
    changed();
    const t0 = performance.now(), frame = (now) => {
      const at = turnAt(Math.max(0, now - t0) * s.opts.speed, times);
      if (at.done) { s.anim = null; s.pos += dir; changed(); done?.(); return; }
      Object.assign(s.anim, { rise: at.rise, t: dir > 0 ? at.t : 1 - at.t });
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  const api = {
    /** Stop everything. A turn in flight is landed at once. */
    land() {
      halt();
      if (s.anim) s.pos = s.anim.i + (s.anim.dir > 0 ? 1 : 0);
      s.anim = null;
      s.playing = false;
    },
    /** Be at position i, without turning anything. */
    jump(i) { api.land(); s.pos = i; changed(); },
    /** One move on or back. A press during a turn lands it and starts the next. */
    step(dir) {
      api.land();
      if (s.pos + dir < 0 || s.pos + dir > s.run.n) changed(); else turn(dir);
    },
    /** Turn to position `to` one move after another, then done(). */
    run(to, done) {
      api.land();
      const next = () => { if (s.pos >= to) done?.(); else turn(1, next); };
      next();
    },
    /** Play by itself to position `to`, with time between turns to read the sentence. */
    play(to) {
      api.land();
      s.playing = true;
      const next = () => turn(1, () => {
        if (!s.playing) return;
        if (s.pos >= to) { s.playing = false; changed(); return; }
        timer = setTimeout(next, still() ? dwellMs(s.opts.speed) : turnTimes(false).gap / s.opts.speed);
      });
      next();
    },
    /** Stop playing. A turn in flight finishes. */
    pause() { clearTimeout(timer); s.playing = false; changed(); },
  };
  return api;
}
