// The screenshot scenes behind ?shot=start|cover|play|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (keep clear of the nearest foe, chase drops, aim at
// the nearest foe and hold the trigger), so the frame is what a short game
// really looks like and the same seed always gives the same frame.

import { BEACON, FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const END_LIMIT_SECONDS = 600;

/** The nearest live foe to the Keeper, or null when the field is empty. */
function nearestFoe(state) {
  let best = null;
  let bestD = Infinity;
  for (const foe of state.foes) {
    const d = Math.hypot(foe.x - state.player.x, foe.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = foe;
    }
  }
  return best === null ? null : { foe: best, dist: bestD };
}

/**
 * A competent pilot: flee what is close, drift back toward the ring, pick up
 * a drop when one is near, and always shoot the nearest foe.
 */
function autopilot(state) {
  const p = state.player;
  const near = nearestFoe(state);
  let sx = 0;
  let sy = 0;
  if (near && near.dist < 150) {
    const d = near.dist || 1;
    sx = (p.x - near.foe.x) / d;
    sy = (p.y - near.foe.y) / d;
  } else {
    const dxB = BEACON.x - p.x;
    const dyB = BEACON.y - p.y;
    const distB = Math.hypot(dxB, dyB) || 1;
    if (distB > 300) {
      sx = dxB / distB;
      sy = dyB / distB;
    }
  }
  let drop = null;
  let dropD = Infinity;
  for (const d of state.drops) {
    const dist = Math.hypot(d.x - p.x, d.y - p.y);
    if (dist < dropD) {
      dropD = dist;
      drop = d;
    }
  }
  if (drop && dropD < 220 && (!near || near.dist > 90)) {
    sx = (drop.x - p.x) / (dropD || 1);
    sy = (drop.y - p.y) / (dropD || 1);
  }
  const len = Math.hypot(sx, sy) || 1;
  // Aim with a human wobble: the pilot is good, not perfect, so the gloom
  // survives long enough to crowd the field — and the game stays honest.
  let aim = { x: BEACON.x, y: BEACON.y - 200 };
  let firing = false;
  if (near) {
    const wob = Math.sin(state.time * 2.1) * 14;
    const dx = near.foe.x - p.x;
    const dy = near.foe.y - p.y;
    const d = near.dist || 1;
    aim = { x: near.foe.x + (-dy / d) * wob, y: near.foe.y + (dx / d) * wob };
    firing = near.dist < 460;
  }
  return { steer: { x: sx / len, y: sy / len }, aim, firing };
}

/** A hurried pilot: it fires wildly, aims badly, and walks straight at the nearest foe. */
function weakPilot(state) {
  const near = nearestFoe(state);
  if (!near) return { steer: { x: 0, y: 0 }, aim: { x: BEACON.x, y: BEACON.y }, firing: true };
  const d = near.dist || 1;
  const wob = Math.sin(state.time * 5) * 42;
  const dx = near.foe.x - state.player.x;
  const dy = near.foe.y - state.player.y;
  return {
    steer: { x: dx / d, y: dy / d },
    aim: { x: near.foe.x + (-dy / d) * wob, y: near.foe.y + (dx / d) * wob },
    firing: true,
  };
}

function simulateUntil(world, pilot, targetWave, minFoes, maxSeconds) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = pilot(world.state);
    const events = world.step(STEP, input.steer, input.aim, input.firing);
    if (events & EVENT_OVER) return true;
    if (world.state.wave >= targetWave && world.state.foes.length >= minFoes) return false;
  }
  return world.state.over;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Unknown names stage the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'cover') {
    // Stop the moment wave 4 is thick with foes, so the cover shows a
    // crowded field instead of the tail of a cleared wave.
    simulateUntil(world, autopilot, 4, 10, 70);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'play') {
    simulateUntil(world, autopilot, 5, 10, 90);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // The hurried pilot never fires and walks at the gloom: the game ends.
    const steps = Math.floor(END_LIMIT_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      const input = weakPilot(world.state);
      const events = world.step(STEP, input.steer, input.aim, input.firing);
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  for (let i = 0; i < Math.floor(START_SECONDS / STEP); i += 1) {
    world.step(STEP, { x: 0, y: 0 }, { x: BEACON.x, y: BEACON.y - 200 }, false);
    if (world.state.over) break;
  }
  return { screen: SCREEN_TITLE, best: 0 };
}

export { FIELD };
