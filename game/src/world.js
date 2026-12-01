// The world: one arena, one beacon, one Keeper, and the gloom that walks in
// from the dark. Enemies are small state machines — perceive, decide, steer —
// with a minimum time in each state so they never flicker between two minds.
//
// Waves are built from a budget (card-game power budget: every foe costs, the
// wave may only spend what it has), and drops come from one weighted table
// fed by one seeded stream, so a seed replays the same game every time.

import { BEACON, COMBO, DROP, DROP_CHANCE, FIELD, FOE, KEEPER, LIVES, PARTICLE_POOL, POWER, WAVE } from './config.js';
import { intRange, pickWeighted, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_BEACON = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_PICKUP = 16;
export const EVENT_KILL = 32;
export const EVENT_NOVA = 64;
export const EVENT_SHOOT = 128;

const FOE_KINDS = ['mote', 'dart', 'wraith', 'hulk'];
const UNLOCK_WAVE = { mote: 1, dart: 2, wraith: 3, hulk: 4 };

function waveBudget(wave) {
  return Math.min(WAVE.budgetCap, WAVE.budgetBase + WAVE.budgetPerWave * (wave - 1));
}

function buildWaveQueue(random, wave) {
  let budget = waveBudget(wave);
  const queue = [];
  let guard = 0;
  while (budget > 0 && guard < 200) {
    guard += 1;
    const unlocked = FOE_KINDS.filter((kind) => UNLOCK_WAVE[kind] <= wave && FOE[kind].cost <= budget);
    if (unlocked.length === 0) break;
    const kind = unlocked[intRange(random, 0, unlocked.length - 1)];
    queue.push(kind);
    budget -= FOE[kind].cost;
  }
  // Shuffle the queue so the wave does not arrive in cost order.
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = intRange(random, 0, i);
    const tmp = queue[i];
    queue[i] = queue[j];
    queue[j] = tmp;
  }
  return queue;
}

export function createWorld(random) {
  const state = {
    time: 0,
    score: 0,
    best: 0,
    kills: 0,
    lives: LIVES,
    wave: 0,
    waveState: 'break',
    waveTimer: 1.2,
    banner: '',
    bannerTime: 0,
    beacon: BEACON.integrity,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    over: false,
    overCause: '',
    shake: 0,
    flash: 0,
    player: {
      x: KEEPER.startX, y: KEEPER.startY, angle: -Math.PI / 2,
      fireTimer: 0, invuln: 0, shieldUntil: 0, tripleUntil: 0, alive: true,
    },
    foes: [],
    bullets: [],
    particles: [],
    drops: [],
    floaters: [],
    spawnQueue: [],
    spawnTimer: 0,
    stars: [],
  };

  // A fixed starfield, laid out once from the stream so it never shimmers.
  for (let i = 0; i < 110; i += 1) {
    state.stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 0.6 + random() * 1.7,
      tw: random() * Math.PI * 2,
      sp: 0.4 + random() * 1.6,
    });
  }

  function burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= PARTICLE_POOL) state.particles.shift();
      const angle = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.9);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        life: 0.45 + random() * 0.5, max: 0.95,
        size: 1.5 + random() * 2.6, colour,
      });
    }
  }

  function floater(x, y, text, colour) {
    state.floaters.push({ x, y, text, colour, life: 1.1, max: 1.1 });
    if (state.floaters.length > 24) state.floaters.shift();
  }

  function spawnFoe(kind) {
    const def = FOE[kind];
    const edge = intRange(random, 0, 3);
    const margin = 30;
    let x = 0;
    let y = 0;
    if (edge === 0) { x = range(random, 0, FIELD.width); y = -margin; }
    else if (edge === 1) { x = FIELD.width + margin; y = range(random, 0, FIELD.height); }
    else if (edge === 2) { x = range(random, 0, FIELD.width); y = FIELD.height + margin; }
    else { x = -margin; y = range(random, 0, FIELD.height); }
    state.foes.push({
      kind, x, y, vx: 0, vy: 0,
      hp: def.hp, maxHp: def.hp,
      radius: def.radius, speed: def.speed * range(random, 0.9, 1.15),
      state: 'seek', stateTime: 0,
      phase: random() * Math.PI * 2,
      wobble: 0,
      flash: 0,
    });
  }

  function startWave() {
    state.wave += 1;
    state.spawnQueue = buildWaveQueue(random, state.wave);
    state.waveState = 'active';
    state.spawnTimer = 0.4;
    state.banner = `WAVE ${state.wave}`;
    state.bannerTime = 2.2;
    if (state.wave === 1) state.banner = 'WAVE 1 — THE GLOOM STIRS';
    else if (state.wave === 3) state.banner = 'WAVE 3 — THEY COME FASTER';
    else if (state.wave === 5) state.banner = 'WAVE 5 — THE HULKS WAKE';
    return EVENT_WAVE;
  }

  function dropRoll(x, y) {
    if (random() > DROP_CHANCE) return;
    const kind = pickWeighted(random, DROP);
    state.drops.push({ kind, x, y, life: POWER.lifeSeconds, bob: random() * Math.PI * 2 });
  }

  function killFoe(index, byNova) {
    const foe = state.foes[index];
    const def = FOE[foe.kind];
    state.foes.splice(index, 1);
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = 1 + Math.min(4, Math.floor(state.combo / 3));
    const gained = def.score * state.multiplier;
    state.score += gained;
    floater(foe.x, foe.y - 14, `+${gained}`, '#ffe08a');
    burst(foe.x, foe.y, def.colour, foe.kind === 'hulk' ? 26 : 12, 190);
    if (foe.kind === 'hulk') {
      for (let i = 0; i < 2; i += 1) {
        state.foes.push({
          kind: 'mote', x: foe.x + (i === 0 ? -22 : 22), y: foe.y,
          vx: 0, vy: 0, hp: 1, maxHp: 1, radius: FOE.mote.radius,
          speed: FOE.mote.speed * 1.25, state: 'seek', stateTime: 0,
          phase: random() * Math.PI * 2, wobble: 0, flash: 0,
        });
      }
    }
    if (!byNova) dropRoll(foe.x, foe.y);
    return EVENT_KILL;
  }

  function hurtPlayer(cause) {
    const p = state.player;
    if (p.invuln > 0 || !p.alive) return EVENT_NONE;
    if (state.time < p.shieldUntil) {
      burst(p.x, p.y, '#7fe7d2', 14, 200);
      floater(p.x, p.y - 26, 'SHIELD HELD', '#7fe7d2');
      p.invuln = 0.8;
      return EVENT_NONE;
    }
    state.lives -= 1;
    state.combo = 0;
    state.multiplier = 1;
    state.shake = 10;
    state.flash = 0.35;
    burst(p.x, p.y, '#ff5964', 30, 260);
    if (state.lives <= 0) {
      p.alive = false;
      state.over = true;
      state.overCause = cause;
      return EVENT_HIT | EVENT_OVER;
    }
    p.x = KEEPER.startX;
    p.y = KEEPER.startY;
    p.invuln = KEEPER.invulnerable;
    // Shove the gloom back so the respawn is not an instant second death.
    for (const foe of state.foes) {
      const dx = foe.x - p.x;
      const dy = foe.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 180) {
        foe.x = p.x + (dx / d) * 180;
        foe.y = p.y + (dy / d) * 180;
      }
    }
    return EVENT_HIT;
  }

  function damageBeacon(amount, x, y) {
    state.beacon = Math.max(0, state.beacon - amount);
    state.flash = 0.25;
    state.shake = 6;
    burst(x, y, '#ff9f1c', 16, 180);
    if (state.beacon <= 0) {
      state.over = true;
      state.overCause = 'The beacon went dark — the last light is out.';
      state.player.alive = false;
      return EVENT_BEACON | EVENT_OVER;
    }
    return EVENT_BEACON;
  }

  // --- enemy steering: one small FSM per kind, perceive -> decide -> steer ---
  function steerFoe(foe, dt) {
    const p = state.player;
    const dxB = BEACON.x - foe.x;
    const dyB = BEACON.y - foe.y;
    const distB = Math.hypot(dxB, dyB) || 1;
    const dxP = p.x - foe.x;
    const dyP = p.y - foe.y;
    const distP = Math.hypot(dxP, dyP) || 1;
    foe.stateTime += dt;
    foe.phase += dt * 2.2;

    if (foe.kind === 'mote') {
      // Drift at the beacon; if the Keeper gets close, turn on them instead.
      // Hysteresis: chase only inside 110, give up outside 150.
      if (foe.state === 'seek' && p.alive && distP < 110) { foe.state = 'chase'; foe.stateTime = 0; }
      else if (foe.state === 'chase' && (!p.alive || distP > 150)) { foe.state = 'seek'; foe.stateTime = 0; }
      const tx = foe.state === 'chase' ? dxP / distP : dxB / distB;
      const ty = foe.state === 'chase' ? dyP / distP : dyB / distB;
      foe.vx = tx * foe.speed;
      foe.vy = ty * foe.speed;
    } else if (foe.kind === 'dart') {
      // Zig-zag at the Keeper, fast and single-minded.
      const wob = Math.sin(foe.phase * 3.2) * 0.75;
      const px = -dyP / distP;
      const py = dxP / distP;
      foe.vx = (dxP / distP + px * wob) * foe.speed;
      foe.vy = (dyP / distP + py * wob) * foe.speed;
    } else if (foe.kind === 'wraith') {
      // Sine-drift at the beacon; every few seconds it lunges forward.
      if (foe.state === 'drift' && foe.stateTime > 2.6) { foe.state = 'lunge'; foe.stateTime = 0; }
      else if (foe.state === 'lunge' && foe.stateTime > 0.55) { foe.state = 'drift'; foe.stateTime = 0; }
      const wob = Math.sin(foe.phase * 1.8) * 0.6;
      const px = -dyB / distB;
      const py = dxB / distB;
      const speed = foe.state === 'lunge' ? foe.speed * 2.1 : foe.speed;
      foe.vx = (dxB / distB + px * wob) * speed;
      foe.vy = (dyB / distB + py * wob) * speed;
    } else {
      // Hulk: slow, straight at the beacon, and it does not turn.
      foe.vx = (dxB / distB) * foe.speed;
      foe.vy = (dyB / distB) * foe.speed;
    }
  }

  function separateFoes() {
    const foes = state.foes;
    for (let i = 0; i < foes.length; i += 1) {
      for (let j = i + 1; j < foes.length; j += 1) {
        const a = foes[i];
        const b = foes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / d) * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }

  function fireBullet(angle, spread) {
    const p = state.player;
    const a = angle + spread;
    state.bullets.push({
      x: p.x + Math.cos(a) * (KEEPER.radius + 8),
      y: p.y + Math.sin(a) * (KEEPER.radius + 8),
      vx: Math.cos(a) * KEEPER.bulletSpeed,
      vy: Math.sin(a) * KEEPER.bulletSpeed,
      radius: KEEPER.bulletRadius,
      life: 1.1,
    });
  }

  function applyDrop(kind) {
    const p = state.player;
    if (kind === 'triple') {
      p.tripleUntil = state.time + POWER.tripleSeconds;
      floater(p.x, p.y - 30, 'TRIPLE SHOT!', '#ffd166');
    } else if (kind === 'shield') {
      p.shieldUntil = state.time + POWER.shieldSeconds;
      floater(p.x, p.y - 30, 'SHIELD UP!', '#7fe7d2');
    } else if (kind === 'mend') {
      state.beacon = Math.min(BEACON.integrity, state.beacon + POWER.mendAmount);
      floater(BEACON.x, BEACON.y - 70, `BEACON +${POWER.mendAmount}`, '#7fe7d2');
    } else if (kind === 'nova') {
      for (let i = state.foes.length - 1; i >= 0; i -= 1) {
        const foe = state.foes[i];
        const d = Math.hypot(foe.x - p.x, foe.y - p.y);
        if (d < POWER.novaRadius) killFoe(i, true);
      }
      burst(p.x, p.y, '#ffe08a', 46, 420);
      state.shake = 12;
      floater(p.x, p.y - 30, 'NOVA!', '#ffe08a');
      return EVENT_NOVA;
    }
    return EVENT_PICKUP;
  }

  function reset() {
    state.time = 0;
    state.score = 0;
    state.kills = 0;
    state.lives = LIVES;
    state.wave = 0;
    state.waveState = 'break';
    state.waveTimer = 1.2;
    state.banner = '';
    state.bannerTime = 0;
    state.beacon = BEACON.integrity;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.over = false;
    state.overCause = '';
    state.shake = 0;
    state.flash = 0;
    state.player.x = KEEPER.startX;
    state.player.y = KEEPER.startY;
    state.player.angle = -Math.PI / 2;
    state.player.fireTimer = 0;
    state.player.invuln = 0;
    state.player.shieldUntil = 0;
    state.player.tripleUntil = 0;
    state.player.alive = true;
    state.foes.length = 0;
    state.bullets.length = 0;
    state.particles.length = 0;
    state.drops.length = 0;
    state.floaters.length = 0;
    state.spawnQueue.length = 0;
    state.spawnTimer = 0;
  }

  // step advances the world one fixed tick. steer is {x,y}, aim is {x,y} in
  // field coordinates, firing is whether the trigger is held. Returns events.
  function step(dt, steer, aim, firing) {
    if (state.over) return EVENT_NONE;
    state.time += dt;
    let events = EVENT_NONE;
    const p = state.player;

    if (state.bannerTime > 0) state.bannerTime -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.4);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // Wave flow: a short break, then spawns until the queue and field clear.
    if (state.waveState === 'break') {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) events |= startWave();
    } else {
      state.spawnTimer -= dt;
      if (state.spawnQueue.length > 0 && state.spawnTimer <= 0 && state.foes.length < WAVE.maxAlive) {
        spawnFoe(state.spawnQueue.shift());
        const interval = Math.max(WAVE.minInterval, WAVE.spawnInterval - state.wave * 0.045);
        state.spawnTimer = interval * range(random, 0.75, 1.25);
      }
      if (state.spawnQueue.length === 0 && state.foes.length === 0) {
        const bonus = 100 * state.wave;
        state.score += bonus;
        floater(BEACON.x, BEACON.y - 70, `WAVE CLEAR +${bonus}`, '#7fe7d2');
        state.waveState = 'break';
        state.waveTimer = WAVE.breakSeconds;
        state.banner = `WAVE ${state.wave} CLEAR`;
        state.bannerTime = 2.0;
      }
    }

    // The Keeper moves, aims and fires.
    if (p.alive) {
      p.x += steer.x * KEEPER.speed * dt;
      p.y += steer.y * KEEPER.speed * dt;
      p.x = Math.max(KEEPER.radius + 8, Math.min(FIELD.width - KEEPER.radius - 8, p.x));
      p.y = Math.max(KEEPER.radius + 8, Math.min(FIELD.height - KEEPER.radius - 8, p.y));
      p.angle = Math.atan2(aim.y - p.y, aim.x - p.x);
      if (p.invuln > 0) p.invuln -= dt;
      p.fireTimer -= dt;
      if (firing && p.fireTimer <= 0) {
        p.fireTimer = KEEPER.fireInterval;
        if (state.time < p.tripleUntil) {
          fireBullet(p.angle, -0.14);
          fireBullet(p.angle, 0);
          fireBullet(p.angle, 0.14);
        } else {
          fireBullet(p.angle, 0);
        }
        events |= EVENT_SHOOT;
      }
    }

    // Foes steer, walk, and touch the beacon or the Keeper.
    for (let i = state.foes.length - 1; i >= 0; i -= 1) {
      const foe = state.foes[i];
      if (foe.flash > 0) foe.flash -= dt;
      steerFoe(foe, dt);
      foe.x += foe.vx * dt;
      foe.y += foe.vy * dt;
      foe.x = Math.max(-60, Math.min(FIELD.width + 60, foe.x));
      foe.y = Math.max(-60, Math.min(FIELD.height + 60, foe.y));
      const distB = Math.hypot(foe.x - BEACON.x, foe.y - BEACON.y);
      if (distB < BEACON.radius + foe.radius * 0.6) {
        const dmg = foe.kind === 'hulk' ? 18 : foe.kind === 'wraith' ? 10 : 6;
        state.foes.splice(i, 1);
        burst(foe.x, foe.y, '#ff9f1c', 14, 170);
        events |= damageBeacon(dmg, foe.x, foe.y);
        if (state.over) return events;
        continue;
      }
      if (p.alive && p.invuln <= 0) {
        const distP = Math.hypot(foe.x - p.x, foe.y - p.y);
        if (distP < foe.radius + KEEPER.radius) {
          state.foes.splice(i, 1);
          burst(foe.x, foe.y, '#ff5964', 16, 200);
          events |= hurtPlayer('The Keeper fell — the gloom closed in.');
          if (state.over) return events;
        }
      }
    }
    separateFoes();

    // Bullets fly and hit.
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const b = state.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        state.bullets.splice(i, 1);
        continue;
      }
      for (let j = state.foes.length - 1; j >= 0; j -= 1) {
        const foe = state.foes[j];
        const dx = foe.x - b.x;
        const dy = foe.y - b.y;
        const rr = foe.radius + b.radius;
        if (dx * dx + dy * dy < rr * rr) {
          state.bullets.splice(i, 1);
          foe.hp -= 1;
          foe.flash = 0.12;
          burst(b.x, b.y, '#ffe08a', 4, 120);
          if (foe.hp <= 0) events |= killFoe(j, false);
          break;
        }
      }
    }

    // Drops drift down gently and expire; the Keeper collects them by touch.
    for (let i = state.drops.length - 1; i >= 0; i -= 1) {
      const drop = state.drops[i];
      drop.life -= dt;
      drop.bob += dt * 3;
      drop.y += 12 * dt;
      if (drop.life <= 0) {
        state.drops.splice(i, 1);
        continue;
      }
      if (p.alive && Math.hypot(drop.x - p.x, drop.y - p.y) < KEEPER.radius + 18) {
        state.drops.splice(i, 1);
        burst(drop.x, drop.y, '#7fe7d2', 12, 150);
        events |= applyDrop(drop.kind);
        if (state.over) return events;
      }
    }

    // Particles and floating score text age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= 34 * dt;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }
    for (const star of state.stars) star.tw += dt * star.sp;

    return events;
  }

  return { state, reset, step };
}
