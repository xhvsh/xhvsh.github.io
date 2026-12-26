// draws snowballs and snowmen on a canvas. a snowman's looks all come from one number, its seed:
// the same seed always gives the same snowman

const Snowman = (() => {
  const COLD = "#5d6f9c";
  const COAL = "#1b1e2b";
  const WOOL = ["#ae35ff", "#2631ff", "#e0484f", "#f0a63a", "#2c9c76"];

  function random(seed) {
    let a = Math.floor(seed * 4294967296) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // hand rolled: round, but never a circle
  function outline(ctx, x, y, r, seed, spin) {
    const s = seed * 40;
    ctx.beginPath();
    for (let k = 0; k < 44; k++) {
      const a = (k / 44) * 6.2832;
      const rough =
        1 + 0.024 * Math.sin(a * 2 + s) + 0.02 * Math.sin(a * 3 + s * 2.1) + 0.011 * Math.sin(a * 7 + s * 3.3) + 0.007 * Math.sin(a * 13 + s);
      ctx.lineTo(x + Math.cos(a + spin) * r * rough, y + Math.sin(a + spin) * r * rough);
    }
    ctx.closePath();
  }

  // smooth snow, the light always comes from the top left
  function ball(ctx, x, y, r, seed, spin = 0) {
    outline(ctx, x, y, r, seed, spin);
    const light = ctx.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x - r * 0.15, y - r * 0.2, r * 1.28);
    light.addColorStop(0, "#ffffff");
    light.addColorStop(0.5, "#f1f5ff");
    light.addColorStop(0.8, "#cbd8f1");
    light.addColorStop(1, "#8b9fca");
    ctx.fillStyle = light;
    ctx.fill();
  }

  // a twig: bends as it grows, gets thinner, and forks. "wild" is how far it strays from its direction
  function twig(ctx, x, y, angle, length, width, rand, forks, wild = 1) {
    const parts = 4;
    let bend = (rand() - 0.5) * 0.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let k = 0; k < parts; k++) {
      const step = (length / parts) * (0.8 + rand() * 0.4);
      const toX = x + Math.cos(angle) * step;
      const toY = y + Math.sin(angle) * step;
      ctx.lineWidth = Math.max(0.7, width * (1 - (k / parts) * 0.65));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo((x + toX) / 2 + Math.sin(angle) * step * bend * 0.4, (y + toY) / 2 - Math.cos(angle) * step * bend * 0.4, toX, toY);
      ctx.stroke();
      x = toX;
      y = toY;
      if (forks && k > 0) {
        const side = k % 2 === 0 ? 1 : -1;
        twig(ctx, x, y, angle + side * (0.5 + rand() * 0.45), length * (0.2 + rand() * 0.14), width * 0.55, rand, false);
      }
      bend = (rand() - 0.5) * 0.9;
      angle += (rand() - 0.5) * 0.65 * wild;
    }
  }

  function pebble(ctx, x, y, r, rand) {
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.85 + rand() * 0.35), r * (0.85 + rand() * 0.3), rand() * 3, 0, 6.2832);
    ctx.fill();
  }

  // the sizes of the three balls and how far each one sits off the middle, for a bottom ball of radius r
  function build(seed, r) {
    const rand = random(seed);
    const middle = r * (0.7 + rand() * 0.1);
    const head = middle * (0.7 + rand() * 0.1);
    const lean = (rand() - 0.5) * 0.16;
    return [
      { r, dx: 0, seed: rand() },
      { r: middle, dx: r * lean, seed: rand() },
      { r: head, dx: r * lean * (0.4 + rand() * 1.3), seed: rand() },
    ];
  }

  // where the middle of each ball is above the ground, the balls press into each other a little
  function levels(parts) {
    const out = [];
    let y = 0;
    parts.forEach((p, k) => {
      y += k ? (parts[k - 1].r + p.r) * 0.84 : p.r * 0.95;
      out.push(y);
    });
    return out;
  }

  // which way a snowman looks when nobody is next to it: below 0 is left, above is right
  function turnOf(look) {
    const rand = random(look * 0.613 + 0.07);
    return (rand() < 0.5 ? -1 : 1) * (0.12 + rand() * 0.24);
  }

  // a little too far, then back
  function growth(dressed, from) {
    const t = Math.min(1, Math.max(0, (dressed - from) / (1 - from)));
    return t <= 0 ? 0 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
  }

  // where an arm starts, seen from the ground under the snowman. side is -1 for left, 1 for right
  function shoulder(parts, side) {
    const m = parts[1];
    return { x: m.dx + side * m.r * 0.8, y: -levels(parts)[1] - m.r * 0.2 };
  }

  // the arms are a picture of their own, so they can go behind the snowmen next to this one.
  // hug is for the left and the right arm: t goes from 0, held out, to 1, around the neighbour
  function arms(ctx, parts, look, dressed = 1, hug = []) {
    const rand = random(look * 1.373 + 0.029);
    const m = parts[1];
    ctx.strokeStyle = "#8d6b54";
    [-1, 1].forEach((side, k) => {
      const { t = 0, angle = 0, length = 0 } = hug[k] || {};
      const out = -0.95 + rand() * 1.25;
      const long = m.r * (1.25 + rand() * 0.45);
      const from = shoulder(parts, side);
      const size = growth(dressed, 0.35);
      ctx.save();
      ctx.translate(from.x, from.y);
      ctx.scale(side * size, size);
      twig(ctx, 0, 0, out + (angle - out) * t, long + (length - long) * t, Math.max(1.4, m.r * 0.11), rand, true, 1 - t * 0.75);
      ctx.restore();
    });
  }

  // everything but the arms. stands on 0,0. "dressed" goes from 0 to 1 while a new snowman gets its face and clothes
  function draw(ctx, parts, look, dressed = 1, turn = turnOf(look)) {
    const at = levels(parts);
    const rand = random(look === null ? 0.5 : look * 0.977 + 0.011);
    const man = look !== null;
    const grow = (from) => growth(dressed, from);
    const head = parts[parts.length - 1];
    const headX = head.dx;
    const headY = -at[at.length - 1];
    const h = head.r;

    // every choice is made up front, so the picture doesn't change while it is being dressed
    const wool = WOOL[(rand() * WOOL.length) | 0];
    const top = rand();
    const cover = top < 0.3 ? "none" : top < 0.55 ? "ears" : top < 0.8 ? "beanie" : "sprout";
    const scarf = rand() < 0.45;
    const tilt = (rand() - 0.5) * 0.3;

    const ears = () => {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(headX + side * h * 0.52, headY - h * 0.62);
        ctx.rotate(side * 0.3 + tilt * 0.3);
        ctx.scale(grow(0.2), grow(0.2));
        ctx.beginPath();
        ctx.moveTo(-h * 0.36, h * 0.3);
        ctx.quadraticCurveTo(-h * 0.26, -h * 0.5, -h * 0.02, -h * 0.82);
        ctx.quadraticCurveTo(h * 0.06, -h * 0.9, h * 0.12, -h * 0.78);
        ctx.quadraticCurveTo(h * 0.38, -h * 0.3, h * 0.36, h * 0.3);
        ctx.closePath();
        ctx.restore();
        ctx.fill();
      }
    };

    if (man) {
      // the purple and blue edges of the logo
      for (const [color, side] of [["#ae35ff", -1], ["#2631ff", 1]]) {
        ctx.save();
        ctx.translate(side * Math.max(1, h * 0.075) * grow(0), 0);
        ctx.fillStyle = color;
        parts.forEach((p, k) => {
          outline(ctx, p.dx, -at[k], p.r, p.seed, p.spin || 0);
          ctx.fill();
        });
        if (cover === "ears") ears();
        ctx.restore();
      }
      ctx.strokeStyle = "#8d6b54";
      if (cover === "ears") {
        ctx.fillStyle = "#e9f0ff";
        ears();
      }
      if (cover === "sprout") {
        const count = 2 + ((rand() * 2) | 0);
        for (let k = 0; k < count; k++) {
          ctx.save();
          ctx.translate(headX + (k - (count - 1) / 2) * h * 0.2, headY - h * 0.85);
          ctx.scale(grow(0.3), grow(0.3));
          twig(ctx, 0, 0, -1.57 + (k - (count - 1) / 2) * 0.55 + tilt, h * (0.55 + rand() * 0.4), Math.max(1, h * 0.09), rand, false);
          ctx.restore();
        }
      }
    }

    parts.forEach((p, k) => {
      if (k) {
        // the ball above throws a soft shadow on the one below
        const under = parts[k - 1];
        ctx.save();
        outline(ctx, under.dx, -at[k - 1], under.r, under.seed, under.spin || 0);
        ctx.clip();
        const y = -at[k] + p.r * 0.2;
        const dark = ctx.createRadialGradient(p.dx + p.r * 0.1, y, p.r * 0.55, p.dx + p.r * 0.1, y, p.r * 1.22);
        dark.addColorStop(0, COLD);
        dark.addColorStop(1, "rgba(93, 111, 156, 0)");
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = dark;
        ctx.fillRect(p.dx - p.r * 1.5, y - p.r * 1.5, p.r * 3, p.r * 3);
        ctx.restore();
      }
      ball(ctx, p.dx, -at[k], p.r, p.seed, p.spin);
    });
    if (!man) return;

    // buttons, they go around with the body when it turns
    const m = parts[1];
    const buttons = 1 + ((rand() * 3) | 0);
    ctx.fillStyle = COAL;
    for (let k = 0; k < buttons; k++) {
      pebble(ctx, m.dx + turn * m.r * 0.95 + (rand() - 0.5) * m.r * 0.08, -at[1] - m.r * 0.2 + k * m.r * 0.36, m.r * 0.075 * grow(0.45), rand);
    }

    if (scarf) {
      const w = h * 0.93 * grow(0.15);
      const y = headY + h * 0.74;
      const swing = Math.min(1, Math.max(-1, -turn * 9)); // slides across the chest while it turns
      const end = headX + swing * w * 0.53;
      const flare = swing * w * 0.04;
      ctx.fillStyle = wool;
      // the loose end hangs down and swings out a little
      ctx.beginPath();
      ctx.moveTo(end - w * 0.2, y + h * 0.1);
      ctx.quadraticCurveTo(end - w * 0.15 + flare, y + h * 0.7, end - w * 0.2 + flare, y + h * 1.1);
      ctx.lineTo(end + w * 0.2 + flare, y + h * 1.06);
      ctx.quadraticCurveTo(end + w * 0.24 + flare, y + h * 0.5, end + w * 0.17, y + h * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(10, 10, 40, 0.28)";
      ctx.fill();
      ctx.fillStyle = wool;
      ctx.beginPath();
      ctx.moveTo(headX - w, y - h * 0.16);
      ctx.quadraticCurveTo(headX, y + h * 0.3, headX + w, y - h * 0.16);
      ctx.quadraticCurveTo(headX + w * 1.12, y + h * 0.08, headX + w * 0.9, y + h * 0.2);
      ctx.quadraticCurveTo(headX, y + h * 0.66, headX - w * 0.9, y + h * 0.2);
      ctx.quadraticCurveTo(headX - w * 1.12, y + h * 0.08, headX - w, y - h * 0.16);
      ctx.fill();
    }

    // face, turned a little to one side
    const faceX = headX + turn * h;
    const eyeY = headY - h * (rand() * 0.12 + (cover === "beanie" ? -0.02 : 0.1)); // clear of the hat
    const gap = h * (0.27 + rand() * 0.08);
    const eye = h * (0.085 + rand() * 0.04) * grow(0.5);
    ctx.fillStyle = COAL;
    pebble(ctx, faceX - gap, eyeY + (rand() - 0.5) * h * 0.06, eye, rand);
    pebble(ctx, faceX + gap, eyeY + (rand() - 0.5) * h * 0.06, eye, rand);
    if (rand() < 0.55) {
      const count = 4 + ((rand() * 2) | 0);
      const smile = 0.16 + rand() * 0.14;
      for (let k = 0; k < count; k++) {
        const t = (k / (count - 1)) * 2 - 1;
        pebble(ctx, faceX + t * h * 0.32, headY + h * (0.5 - smile * t * t) + (rand() - 0.5) * h * 0.04, h * 0.05 * grow(0.6), rand);
      }
    }
    const way = turn < 0 ? -1 : 1;
    // it points at you while the head turns past the middle
    const long = h * (0.6 + rand() * 0.55) * grow(0.4) * Math.min(1, 0.25 + Math.abs(turn) * 7);
    const droop = h * (rand() * 0.22 - 0.04);
    const noseX = faceX + way * h * 0.04;
    const noseY = headY + h * 0.12;
    ctx.fillStyle = "#ff8536";
    ctx.beginPath();
    ctx.moveTo(noseX - way * h * 0.05, noseY - h * 0.12);
    ctx.quadraticCurveTo(noseX + way * long * 0.5, noseY - h * 0.12, noseX + way * long, noseY + droop);
    ctx.quadraticCurveTo(noseX + way * long * 0.45, noseY + h * 0.14 + droop * 0.4, noseX - way * h * 0.03, noseY + h * 0.12);
    ctx.quadraticCurveTo(noseX - way * h * 0.15, noseY, noseX - way * h * 0.05, noseY - h * 0.12);
    ctx.fill();

    if (cover === "beanie") {
      ctx.save();
      // wider than the head all the way up, so no snow shows around it
      ctx.translate(headX, headY - h * 0.36);
      ctx.rotate(tilt * 0.5);
      ctx.scale(grow(0.25), grow(0.25));
      ctx.fillStyle = wool;
      ctx.beginPath();
      ctx.moveTo(-h * 1.08, h * 0.02);
      ctx.bezierCurveTo(-h * 1.14, -h * 0.62, -h * 0.62, -h * 1.06, h * 0.06, -h * 1.04);
      ctx.bezierCurveTo(h * 0.7, -h * 1.02, h * 1.14, -h * 0.58, h * 1.08, h * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(10, 10, 40, 0.25)";
      ctx.fill();
      ctx.fillStyle = wool;
      ctx.beginPath();
      ctx.moveTo(-h * 1.1, -h * 0.2);
      ctx.quadraticCurveTo(0, -h * 0.38, h * 1.1, -h * 0.2);
      ctx.quadraticCurveTo(h * 1.2, 0, h * 1.08, h * 0.16);
      ctx.quadraticCurveTo(0, -h * 0.02, -h * 1.08, h * 0.16);
      ctx.quadraticCurveTo(-h * 1.2, 0, -h * 1.1, -h * 0.2);
      ctx.fill();
      ctx.restore();
    }
  }

  return { ball, outline, build, levels, turnOf, shoulder, arms, draw };
})();
