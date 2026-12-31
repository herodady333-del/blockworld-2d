/** Shared pixel-art humanoid renderer used by the player and humanoid mobs. */

const OUTLINE = '#14131a';

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function outlined(ctx, x, y, w, h, color) {
  rect(ctx, x - 0.6, y - 0.6, w + 1.2, h + 1.2, OUTLINE);
  rect(ctx, x, y, w, h, color);
}

function limb(ctx, ox, oy, len, wid, angle, color, boot) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(angle);
  outlined(ctx, -wid / 2, -0.5, wid, len, color);
  if (boot) rect(ctx, -wid / 2, len - 3, wid, 3, boot);
  ctx.restore();
}

/**
 * @param {object} o
 *  x,y        feet-centre position (world px)
 *  facing     1 or -1
 *  phase      walk cycle phase
 *  walking    boolean
 *  airborne   boolean
 *  swing      0..1 attack animation progress (or -1 for none)
 *  colors     {skin, skinShade, hair, shirt, shirtShade, pants, boots, eye}
 *  hurt       0..1 white flash
 *  scale      art scale (1 = 30px tall)
 */
export function drawHumanoid(ctx, o) {
  const c = o.colors;
  const dir = o.facing >= 0 ? 1 : -1;
  const walking = o.walking && !o.airborne;
  const swing = Math.sin(o.phase) * (walking ? 0.55 : 0.08);
  const bob = walking ? Math.sin(o.phase * 2) * 0.6 : Math.sin((o.time || 0) * 2) * 0.35;

  ctx.save();
  ctx.translate(Math.round(o.x), Math.round(o.y));
  ctx.scale(dir * (o.scale || 1), o.scale || 1);

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 6.5, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // back arm
  const backAngle = o.armsForward ? -1.35 : swing * 1.1 + 0.15;
  limb(ctx, -2.5, -19 + bob, 9, 3, backAngle, c.shirtShade, c.skinShade);
  // back leg
  limb(ctx, -2, -10 + bob, 10, 4, -swing, c.pantsShade || c.pants, c.boots);

  // torso
  outlined(ctx, -5, -21 + bob, 10, 11, c.shirt);
  rect(ctx, -5, -21 + bob, 10, 2, c.shirtLight || c.shirt);
  rect(ctx, -5, -12 + bob, 10, 2, c.pants);
  rect(ctx, -1.5, -20 + bob, 3, 7, c.shirtShade);

  // front leg
  limb(ctx, 2, -10 + bob, 10, 4, swing, c.pants, c.boots);

  // head
  outlined(ctx, -5, -30 + bob, 10, 10, c.skin);
  rect(ctx, -5, -30 + bob, 10, 3, c.hair);
  rect(ctx, -5.4, -28 + bob, 2, 4, c.hair);
  rect(ctx, -4.5, -27.5 + bob, 1.4, 2, c.eye);
  rect(ctx, 0.8, -27.5 + bob, 1.6, 2, c.eye);
  rect(ctx, 2.2, -26.5 + bob, 1.2, 1.6, c.eye);
  rect(ctx, -1, -23 + bob, 2.4, 1.2, c.mouth || '#8a5a4a');
  rect(ctx, 4.6, -25 + bob, 1.4, 2.2, c.skinShade);

  // front arm + held item
  let armAngle = -swing * 1.1 - 0.15;
  if (o.swing >= 0) armAngle = -1.5 + Math.sin(o.swing * Math.PI) * 2.4;
  if (o.airborne) armAngle = -0.9;
  if (o.armsForward) armAngle = -1.35;
  ctx.save();
  ctx.translate(3.5, -19 + bob);
  ctx.rotate(armAngle);
  outlined(ctx, -1.5, -0.5, 3, 9, c.shirt);
  rect(ctx, -1.5, 6, 3, 3, c.skin);
  if (o.heldIcon) {
    ctx.save();
    ctx.translate(0, 8.5);
    ctx.rotate(-armAngle * 0.45 - 0.5);
    ctx.imageSmoothingEnabled = false;
    const s = o.heldScale || 0.62;
    ctx.drawImage(o.heldIcon, -8 * s, -8 * s, 16 * s, 16 * s);
    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
}

export const PLAYER_COLORS = {
  skin: '#e8b98f',
  skinShade: '#c9986f',
  hair: '#4a3020',
  shirt: '#3f7fbf',
  shirtLight: '#5b9bdb',
  shirtShade: '#2f6499',
  pants: '#3b4a63',
  pantsShade: '#2e3a4f',
  boots: '#2b2b33',
  eye: '#20222c',
  mouth: '#a8654f',
};

export const HUSK_COLORS = {
  skin: '#7f8a5a',
  skinShade: '#5f6a42',
  hair: '#2e3322',
  shirt: '#3a3f2e',
  shirtLight: '#4a5039',
  shirtShade: '#2a2e20',
  pants: '#2f3326',
  pantsShade: '#262a1e',
  boots: '#1e2118',
  eye: '#e04b3a',
  mouth: '#3a3020',
};
