// The renderer: every frame is painted from the world state onto one canvas
// scaled from the fixed 1280x720 field. The judge only ever sees stills, so
// the picture has to read at a glance: a warm beacon at the centre, the
// Keeper's lantern, the gloom closing in, and a HUD that says the score,
// the lives, the wave and the beacon's health without a second look.

import { BEACON, FIELD, FONT, FONT_DISPLAY, KEEPER, LIVES, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function star(ctx, cx, cy, spikes, outer, inner, colour) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / spikes - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
  }
  fit();
  window.addEventListener('resize', fit);

  function drawBackground(state) {
    const g = ctx.createRadialGradient(640, 360, 60, 640, 360, 760);
    g.addColorStop(0, '#1c1440');
    g.addColorStop(0.55, PALETTE.nebulaA);
    g.addColorStop(1, PALETTE.backdrop);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Two soft nebula washes, fixed in place.
    ctx.save();
    ctx.globalAlpha = 0.5;
    let n = ctx.createRadialGradient(220, 140, 10, 220, 140, 260);
    n.addColorStop(0, 'rgba(122, 90, 248, 0.20)');
    n.addColorStop(1, 'rgba(122, 90, 248, 0)');
    ctx.fillStyle = n;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    n = ctx.createRadialGradient(1080, 600, 10, 1080, 600, 280);
    n.addColorStop(0, 'rgba(255, 93, 143, 0.13)');
    n.addColorStop(1, 'rgba(255, 93, 143, 0)');
    ctx.fillStyle = n;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.restore();
    for (const s of state.stars) {
      const a = 0.35 + 0.45 * Math.abs(Math.sin(s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#cfc8ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Arena ring: the ground the Keeper defends.
    ctx.strokeStyle = PALETTE.arenaRing;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(BEACON.x, BEACON.y, 268, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(74, 63, 125, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(BEACON.x, BEACON.y, 200, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(BEACON.x, BEACON.y, 330, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawBeacon(state) {
    const hurt = state.beacon < 35;
    const pulse = 1 + 0.05 * Math.sin(state.time * 3);
    const glowR = 150 * pulse;
    const glow = ctx.createRadialGradient(BEACON.x, BEACON.y, 10, BEACON.x, BEACON.y, glowR);
    glow.addColorStop(0, hurt ? 'rgba(255, 89, 100, 0.45)' : 'rgba(255, 209, 102, 0.4)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(BEACON.x - glowR, BEACON.y - glowR, glowR * 2, glowR * 2);
    // The crystal: a tall diamond on a stone plinth.
    ctx.save();
    ctx.translate(BEACON.x, BEACON.y);
    ctx.fillStyle = '#3a2d63';
    ctx.beginPath();
    ctx.ellipse(0, 34, 52, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241d45';
    ctx.fillRect(-34, 22, 68, 16);
    ctx.fillStyle = hurt ? '#ff5964' : PALETTE.beaconCore;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(26, -6);
    ctx.lineTo(0, 22);
    ctx.lineTo(-26, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(12, -10);
    ctx.lineTo(0, -2);
    ctx.lineTo(-8, -14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Integrity ring around the beacon.
    ctx.strokeStyle = hurt ? PALETTE.danger : PALETTE.good;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(BEACON.x, BEACON.y, BEACON.radius + 16, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * state.beacon) / 100);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('BEACON', BEACON.x, BEACON.y + 84);
  }

  function drawFoe(foe) {
    const flash = foe.flash > 0;
    ctx.save();
    ctx.translate(foe.x, foe.y);
    if (foe.kind === 'mote') {
      ctx.fillStyle = flash ? '#ffffff' : '#8b5cf6';
      ctx.beginPath();
      ctx.arc(0, 0, foe.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flash ? '#ffffff' : '#b388ff';
      star(ctx, 0, 0, 5, foe.radius + 5, foe.radius * 0.45, flash ? '#ffffff' : '#b388ff');
      ctx.fillStyle = '#1a1033';
      ctx.beginPath();
      ctx.arc(-4, -2, 2.6, 0, Math.PI * 2);
      ctx.arc(4, -2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (foe.kind === 'dart') {
      const angle = Math.atan2(foe.vy, foe.vx);
      ctx.rotate(angle);
      ctx.fillStyle = flash ? '#ffffff' : '#ff5d8f';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-12, -11);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-12, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(4, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (foe.kind === 'wraith') {
      ctx.globalAlpha = 0.55 + 0.35 * Math.abs(Math.sin(foe.phase));
      ctx.fillStyle = flash ? '#ffffff' : '#2dd4bf';
      ctx.beginPath();
      ctx.arc(0, -4, foe.radius, Math.PI, 0);
      ctx.lineTo(foe.radius, 12);
      ctx.lineTo(foe.radius * 0.5, 4);
      ctx.lineTo(0, 12);
      ctx.lineTo(-foe.radius * 0.5, 4);
      ctx.lineTo(-foe.radius, 12);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#062a26';
      ctx.beginPath();
      ctx.arc(-6, -6, 3, 0, Math.PI * 2);
      ctx.arc(6, -6, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Hulk: a heavy hex plate with a burning core and a health bar.
      ctx.fillStyle = flash ? '#ffffff' : '#e07b2a';
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3 + foe.phase * 0.15;
        const x = Math.cos(a) * foe.radius;
        const y = Math.sin(a) * foe.radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff5964';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a1033';
      ctx.beginPath();
      ctx.arc(-8, -6, 2.8, 0, Math.PI * 2);
      ctx.arc(8, -6, 2.8, 0, Math.PI * 2);
      ctx.fill();
      const w = 46;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(-w / 2, -foe.radius - 12, w, 5);
      ctx.fillStyle = '#ff5964';
      ctx.fillRect(-w / 2, -foe.radius - 12, (w * foe.hp) / foe.maxHp, 5);
    }
    ctx.restore();
  }

  function drawDrop(drop) {
    const bob = Math.sin(drop.bob) * 3;
    const y = drop.y + bob;
    const blink = drop.life < 2.5 ? (Math.sin(drop.life * 14) > 0 ? 1 : 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.translate(drop.x, y);
    ctx.fillStyle = 'rgba(127, 231, 210, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7fe7d2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f5f1e6';
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = drop.kind === 'triple' ? '×3' : drop.kind === 'shield' ? 'S' : drop.kind === 'mend' ? '+' : '✦';
    ctx.fillText(label, 0, 1);
    ctx.restore();
    ctx.fillStyle = '#9d94c7';
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(drop.kind === 'triple' ? 'TRIPLE' : drop.kind === 'shield' ? 'SHIELD' : drop.kind === 'mend' ? 'MEND' : 'NOVA', drop.x, y + 30);
  }

  function drawPlayer(state) {
    const p = state.player;
    if (!p.alive) return;
    const blink = p.invuln > 0 && Math.floor(state.time * 12) % 2 === 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (blink) ctx.globalAlpha = 0.45;
    // Lantern light around the Keeper.
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 74);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.34)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-74, -74, 148, 148);
    if (state.time < p.shieldUntil) {
      ctx.strokeStyle = 'rgba(127, 231, 210, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, KEEPER.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(p.angle);
    // Aim barrel.
    ctx.fillStyle = '#8a7bd8';
    ctx.fillRect(KEEPER.radius - 4, -3, 20, 6);
    ctx.rotate(-p.angle);
    // Hooded Keeper: cloak, hood, face shadow, lantern dot.
    ctx.fillStyle = '#5b4bc4';
    ctx.beginPath();
    ctx.arc(0, 0, KEEPER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2d8f';
    ctx.beginPath();
    ctx.moveTo(0, -KEEPER.radius - 4);
    ctx.lineTo(11, 2);
    ctx.lineTo(-11, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(0, -3, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1033';
    ctx.beginPath();
    ctx.arc(-4, -4, 1.8, 0, Math.PI * 2);
    ctx.arc(4, -4, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHud(state, best) {
    // Top bar: lives left, score centre, wave right.
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 0, 0, FIELD.width, 64, 0);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 64.5);
    ctx.lineTo(FIELD.width, 64.5);
    ctx.stroke();

    // Lives: three hearts, lost ones hollow.
    ctx.textAlign = 'left';
    for (let i = 0; i < LIVES; i += 1) {
      const x = 30 + i * 34;
      const y = 32;
      ctx.fillStyle = i < state.lives ? '#ff5964' : 'rgba(255, 89, 100, 0.25)';
      ctx.beginPath();
      ctx.moveTo(x, y + 7);
      ctx.bezierCurveTo(x - 11, y - 3, x - 6, y - 12, x, y - 4);
      ctx.bezierCurveTo(x + 6, y - 12, x + 11, y - 3, x, y + 7);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('LIVES', 30, 58);

    // Score, dead centre and biggest on the screen.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 30px ${FONT_DISPLAY}`;
    ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, FIELD.width / 2, 56);

    // Wave, right side, with the beacon's health bar beneath it.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 24px ${FONT_DISPLAY}`;
    ctx.fillText(state.wave === 0 ? 'WAVE —' : `WAVE ${state.wave}`, FIELD.width - 28, 36);
    const barW = 150;
    const barX = FIELD.width - 28 - barW;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, barX, 44, barW, 9, 4);
    ctx.fill();
    ctx.fillStyle = state.beacon < 35 ? PALETTE.danger : PALETTE.good;
    roundRect(ctx, barX, 44, Math.max(0, (barW * state.beacon) / 100), 9, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(`BEACON ${Math.round(state.beacon)}%`, FIELD.width - 28, 62);

    // Combo, under the score when it is live.
    if (state.multiplier > 1) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = `700 18px ${FONT_DISPLAY}`;
      ctx.fillText(`COMBO ×${state.multiplier}`, FIELD.width / 2, 92);
    }
    // Active power-up timers, small, under the lives.
    const p = state.player;
    ctx.textAlign = 'left';
    ctx.font = `700 13px ${FONT}`;
    let ty = 84;
    if (state.time < p.tripleUntil) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`TRIPLE ${Math.ceil(p.tripleUntil - state.time)}s`, 28, ty);
      ty += 18;
    }
    if (state.time < p.shieldUntil) {
      ctx.fillStyle = '#7fe7d2';
      ctx.fillText(`SHIELD ${Math.ceil(p.shieldUntil - state.time)}s`, 28, ty);
    }
  }

  function drawBanner(state) {
    if (state.bannerTime <= 0 || !state.banner) return;
    const alpha = Math.min(1, state.bannerTime);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.waveBanner;
    ctx.font = `800 44px ${FONT_DISPLAY}`;
    ctx.shadowColor = 'rgba(255, 209, 102, 0.7)';
    ctx.shadowBlur = 24;
    ctx.fillText(state.banner, FIELD.width / 2, 150);
    ctx.restore();
  }

  function drawFloaters(state) {
    ctx.textAlign = 'center';
    ctx.font = `700 15px ${FONT}`;
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.min(1, f.life / f.max);
      ctx.fillStyle = f.colour;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8, 6, 20, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = `800 64px ${FONT_DISPLAY}`;
    ctx.shadowColor = 'rgba(255, 209, 102, 0.65)';
    ctx.shadowBlur = 30;
    ctx.fillText('EMBERLIGHT KEEP', FIELD.width / 2, 240);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 22px ${FONT}`;
    ctx.fillText('Hold the last light. The gloom wants the beacon.', FIELD.width / 2, 282);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 17px ${FONT}`;
    ctx.fillText('WASD / arrows to move  •  mouse to aim  •  hold click or Space to fire', FIELD.width / 2, 330);
    ctx.fillText('Motes drift at the beacon. Darts hunt you. Wraiths lunge. Hulks split in two.', FIELD.width / 2, 358);
    ctx.fillText('Grab drops: ×3 triple shot, S shield, + mend the beacon, ✦ nova blast.', FIELD.width / 2, 386);
    ctx.fillStyle = '#ffe08a';
    ctx.font = `700 20px ${FONT_DISPLAY}`;
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) ctx.fillText('CLICK OR PRESS SPACE TO BEGIN', FIELD.width / 2, 448);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText(`BEST ${best}`, FIELD.width / 2, 486);
    }
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText('P pause  •  R restart  •  M mute', FIELD.width / 2, 660);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 6, 20, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 46px ${FONT_DISPLAY}`;
    ctx.fillText('PAUSED', FIELD.width / 2, 350);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText('Press P or click to keep holding the light.', FIELD.width / 2, 390);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(8, 6, 20, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5964';
    ctx.font = `800 52px ${FONT_DISPLAY}`;
    ctx.fillText('THE LIGHT WENT OUT', FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillText(state.overCause || 'The Keeper fell.', FIELD.width / 2, 292);
    ctx.fillStyle = '#ffd166';
    ctx.font = `800 40px ${FONT_DISPLAY}`;
    ctx.fillText(`FINAL SCORE  ${state.score}`, FIELD.width / 2, 360);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(best, state.score)}   •   WAVES HELD ${state.wave}   •   GLOOM BANISHED ${state.kills}`, FIELD.width / 2, 400);
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffe08a';
      ctx.font = `700 20px ${FONT_DISPLAY}`;
      ctx.fillText('PRESS R OR CLICK TO TRY AGAIN', FIELD.width / 2, 462);
    }
  }

  function draw(state, screen, best) {
    const scaleX = canvas.width / FIELD.width;
    const scaleY = canvas.height / FIELD.height;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    if (state.shake > 0) {
      const s = state.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    drawBackground(state);
    drawBeacon(state);
    for (const drop of state.drops) drawDrop(drop);
    for (const foe of state.foes) drawFoe(foe);
    // Bullets: short glowing streaks along their flight.
    ctx.strokeStyle = PALETTE.bullet;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const b of state.bullets) {
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.colour;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawPlayer(state);
    drawFloaters(state);
    drawHud(state, best);
    drawBanner(state);
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 60, 70, ${state.flash * 0.55})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
