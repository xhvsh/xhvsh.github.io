// winter: falling snow, and snow lying on buttons, cards and tiles that can be played with:
// brush it, flick it up, press to scoop a snowball, let go fast to throw it or slowly to put it down.
// three balls on top of each other become a snowman, and two snowmen side by side fall in love.
// the toggle in the header turns all of it off and the choice is remembered

(() => {
  const root = document.documentElement;
  const toggle = document.getElementById("winter-toggle");
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  // drawn by the processor: right for small pictures that rarely change. on the graphics card every new kind of
  // shape can cost a tenth of a second the first time it is drawn
  const small = { willReadFrequently: true };

  // the two layers that cover the window are drawn by the graphics card, and only from ready made pictures.
  // they never get more than this many pixels, big screens would be slow
  const layerScale = (most) => Math.min(dpr(), most, Math.sqrt(4200000 / (root.clientWidth * window.innerHeight)));

  function picture(size, paint) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", small);
    ctx.translate(size / 2, size / 2);
    paint(ctx, size / 2);
    return canvas;
  }

  const dot = picture(32, (ctx, r) => {
    ctx.fillStyle = "#eef4ff";
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, 6.283);
    ctx.fill();
  });

  const pointer = { x: -999, y: -999, lastX: -999, lastY: -999, moved: false };

  // falling snow

  const sky = document.createElement("canvas");
  sky.className = "snow winter-only";
  sky.setAttribute("aria-hidden", "true");
  document.body.prepend(sky);
  const skyCtx = sky.getContext("2d");
  let skyW = 0;
  let skyH = 0;
  let flakes = [];
  let quiet = []; // text on the bare page: flakes go faint around it
  let lastScroll = window.scrollY;

  const newFlake = () => {
    const depth = Math.random() ** 1.7; // 0 is far away, 1 is close
    return {
      x: Math.random() * skyW,
      y: Math.random() * skyH,
      depth,
      r: 0.7 + depth * 2,
      speed: 16 + depth * 34,
      alpha: 0.22 + depth * 0.42,
      phase: Math.random() * 6.28,
      sway: 6 + Math.random() * 12,
      crystal: depth > 0.6 && Math.random() < 0.3,
    };
  };

  function sizeSky() {
    const w = root.clientWidth;
    const h = window.innerHeight;
    const scale = layerScale(1.5);
    const count = clamp(Math.round((w * h) / 12000), 28, 170);
    if (w !== skyW || !flakes.length) {
      skyW = w;
      skyH = h;
      flakes = Array.from({ length: count }, newFlake);
    } else {
      // phones change only the height while the address bar hides: keep the flakes where they are
      skyH = h;
      while (flakes.length < count) flakes.push(newFlake());
      flakes.length = count;
    }
    sky.width = Math.round(w * scale);
    sky.height = Math.round(h * scale);
    skyCtx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function findQuiet() {
    const text = ".hero h1, .hero-lede, .section-kicker, .section-note, .footer-note, .footer-copy";
    quiet = [...document.querySelectorAll(text)].map((el) => {
      const box = el.getBoundingClientRect();
      return { l: box.left, r: box.right, t: box.top + window.scrollY, b: box.bottom + window.scrollY };
    });
  }

  const crystal = picture(48, (ctx, r) => {
    const size = r - 3;
    ctx.strokeStyle = "#e8f1ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -size);
      ctx.moveTo(-size * 0.28, -size * 0.85);
      ctx.lineTo(0, -size * 0.55);
      ctx.lineTo(size * 0.28, -size * 0.85);
    }
    ctx.stroke();
  });

  function drawSky(dt, now) {
    const scroll = window.scrollY;
    const scrolled = scroll - lastScroll;
    lastScroll = scroll;
    const wind = Math.sin(now / 7000) * 9 + Math.sin(now / 2900) * 4;
    const near = quiet.filter((q) => q.b > scroll - 30 && q.t < scroll + skyH + 30);
    skyCtx.clearRect(0, 0, skyW, skyH);
    for (const f of flakes) {
      f.phase += dt * 0.8;
      f.x += (wind * (0.4 + f.depth) + Math.sin(f.phase) * f.sway) * dt;
      f.y += f.speed * dt - scrolled * f.depth * 0.35;
      if (f.x < -8) f.x += skyW + 16;
      if (f.x > skyW + 8) f.x -= skyW + 16;
      if (f.y > skyH + 8) {
        f.y = -8;
        f.x = Math.random() * skyW;
      } else if (f.y < -40) {
        f.y = skyH + 6;
      }
      let clear = 1;
      for (const q of near) {
        const dx = Math.max(q.l - f.x, 0, f.x - q.r);
        const y = f.y + scroll;
        const dy = Math.max(q.t - y, 0, y - q.b);
        clear = Math.min(clear, Math.hypot(dx, dy) / 26);
      }
      skyCtx.globalAlpha = f.alpha * (0.12 + 0.88 * clear);
      if (f.crystal) {
        const size = 2.8 + f.r * 1.45;
        skyCtx.save();
        skyCtx.translate(f.x, f.y);
        skyCtx.rotate(f.phase * 0.4);
        skyCtx.drawImage(crystal, -size, -size, size * 2, size * 2);
        skyCtx.restore();
      } else {
        skyCtx.drawImage(dot, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      }
    }
    skyCtx.globalAlpha = 1;
  }

  // snow lying on things. each one is a row of heights along the top edge. the pointer works like a hand:
  // it pushes the snow ahead of it, the pile gets steep and slides, and what doesn't fit falls off the edge.
  // a thin layer stays behind, and new snow settles very slowly

  const STEP = 3;
  const PAD = 28; // room above the edge for piles
  const SIDE = 12; // and beside it: less than the page margin, or phones could scroll sideways
  const caps = [];
  let live = []; // the ones on screen

  function addCap(el, host, depth) {
    const canvas = document.createElement("canvas");
    canvas.className = "snow-cap winter-only";
    canvas.setAttribute("aria-hidden", "true");
    // first in a grid, so :last-child keeps matching the last card
    if (host === el) el.append(canvas);
    else host.prepend(canvas);
    const cap = {
      el, host, canvas, depth,
      ctx: canvas.getContext("2d", small),
      seed: Math.random() * 100,
      heights: [], full: [], packed: [], edge: [], left: 0, top: 0,
      width: 0, spill: 0, loose: false, wait: 0, grown: 0, at: performance.now(),
      pad: PAD, side: SIDE, most: Math.min(8 + depth * 1.6, 22), // the highest pile it can hold
      settle: 9, // seconds to full height
      visible: true, dirty: true,
    };
    caps.push(cap);
    seen?.observe(el);
    return cap;
  }

  const seen =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              caps.find((c) => c.el === entry.target).visible = entry.isIntersecting;
            }
          },
          { rootMargin: "60px" },
        )
      : null;

  function layCap(cap) {
    const { el, host, canvas, ctx, depth, seed } = cap;
    const inside = host === el;
    const w = el.offsetWidth;
    if (!w) return;
    canvas.style.left = `${(inside ? -el.clientLeft : el.offsetLeft) - SIDE}px`;
    canvas.style.top = `${(inside ? -el.clientTop : el.offsetTop) - PAD}px`;
    if (w === cap.width && cap.scale === dpr()) return;
    const round = getComputedStyle(el).borderTopLeftRadius;
    const radius = (parseFloat(round) || 0) * (round.endsWith("%") ? w / 100 : 1);
    const cells = Math.floor(w / STEP) + 1;
    const old = cap.heights;
    cap.width = w;
    cap.scale = dpr();
    cap.full = [];
    cap.edge = [];
    cap.heights = [];
    cap.packed = Array(cells).fill(1);
    for (let i = 0; i < cells; i++) {
      const x = Math.min(i * STEP, w);
      const side = Math.min(x, w - x);
      const corner = Math.max(0, radius - side);
      const taper = clamp((side - radius * 0.25) / (radius * 1.3 + 4), 0, 1);
      const bumps =
        0.66 + 0.2 * Math.sin(x * 0.045 + seed) + 0.1 * Math.sin(x * 0.11 + seed * 2.3) + 0.06 * Math.sin(x * 0.27 + seed * 4);
      cap.edge.push(radius - Math.sqrt(radius * radius - corner * corner));
      cap.full.push(depth * bumps * Math.sin((taper * Math.PI) / 2));
      const before = old.length ? old[Math.round((i / (cells - 1)) * (old.length - 1))] : cap.full[i] * 0.45;
      cap.heights.push(reducedMotion && !old.length ? cap.full[i] : Math.min(before, cap.full[i]));
    }
    const cssW = w + SIDE * 2;
    const cssH = PAD * 2 + 6;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.round(cssW * cap.scale);
    canvas.height = Math.round(cssH * cap.scale);
    ctx.setTransform(cap.scale, 0, 0, cap.scale, 0, 0);
    cap.shade = ctx.createLinearGradient(0, PAD - depth, 0, PAD + 4);
    cap.shade.addColorStop(0, "#ffffff");
    cap.shade.addColorStop(0.55, "#edf3ff");
    cap.shade.addColorStop(1, "#b4c6e8");
    cap.dirty = true;
  }

  // how far the snow hangs over the edge: a little, and in soft lumps
  const lip = (cap, i) => Math.min(cap.heights[i], cap.full[i]) * (0.24 + 0.2 * Math.sin(i * 0.42 + cap.seed) ** 2);

  function drawCap(cap) {
    const { ctx, heights, edge, width, pad, side } = cap;
    const n = heights.length;
    ctx.clearRect(0, 0, width + side * 2, pad * 2 + 6);
    ctx.fillStyle = cap.shade;
    ctx.beginPath();
    ctx.moveTo(side, pad + edge[0]);
    // curves through the middle of each step, so brushed snow keeps a soft outline
    const px = (i) => side + Math.min(i * STEP, width);
    const top = (i) => pad + edge[i] - heights[i];
    const low = (i) => pad + edge[i] + lip(cap, i);
    for (let i = 0; i < n - 1; i++) ctx.quadraticCurveTo(px(i), top(i), (px(i) + px(i + 1)) / 2, (top(i) + top(i + 1)) / 2);
    ctx.lineTo(px(n - 1), pad + edge[n - 1]);
    for (let i = n - 1; i > 0; i--) ctx.quadraticCurveTo(px(i), low(i), (px(i) + px(i - 1)) / 2, (low(i) + low(i - 1)) / 2);
    ctx.fill();
  }

  // the end of the page, under the footer: whatever isn't caught on the way down piles up here. nothing settles
  // on it by itself, and what lies there slowly goes away again
  const floorCanvas = document.createElement("canvas");
  floorCanvas.className = "snow-floor winter-only";
  floorCanvas.setAttribute("aria-hidden", "true");
  document.body.append(floorCanvas);
  const floor = {
    floor: true, el: floorCanvas, canvas: floorCanvas, ctx: floorCanvas.getContext("2d", small), depth: 20, seed: 3,
    heights: [], full: [], packed: [], edge: [], left: 0, top: 0, width: 0, spill: 0, loose: false, wait: 0, grown: 0,
    at: 0, pad: 72, side: 0, most: 46, settle: 1, visible: true, dirty: false,
  };
  caps.push(floor);
  seen?.observe(floorCanvas);

  function layFloor() {
    const w = root.clientWidth;
    floor.top = Math.max(window.innerHeight, Math.round(document.body.getBoundingClientRect().bottom + window.scrollY));
    floorCanvas.style.top = `${floor.top - floor.pad}px`;
    yard.style.height = `${floor.top}px`;
    const scale = dpr();
    if (w === floor.width && scale === floor.scale) return;
    const cells = Math.floor(w / STEP) + 2;
    floor.heights = Array.from({ length: cells }, (_, i) => floor.heights[i] || 0);
    floor.full = Array(cells).fill(0);
    floor.edge = Array(cells).fill(0);
    floor.packed = Array(cells).fill(1);
    floor.width = w;
    floor.scale = scale;
    floorCanvas.width = Math.round(w * scale);
    floorCanvas.height = Math.round(floor.pad * scale);
    floor.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    floor.shade = floor.ctx.createLinearGradient(0, floor.pad - 40, 0, floor.pad);
    floor.shade.addColorStop(0, "#ffffff");
    floor.shade.addColorStop(0.5, "#edf3ff");
    floor.shade.addColorStop(1, "#b4c6e8");
    floor.dirty = true;
  }

  // everything that was put down stands in here

  const yard = document.createElement("div");
  yard.className = "snow-yard winter-only";
  yard.setAttribute("aria-hidden", "true");
  document.body.append(yard);

  // loose snow: everything that came off flies through this layer, in page coordinates. it is kept as an
  // amount, so what falls on another edge lies there again. one unit is one cell wide and one pixel high

  const air = document.createElement("canvas");
  air.className = "snow-air winter-only";
  air.setAttribute("aria-hidden", "true");
  document.body.append(air);
  const airCtx = air.getContext("2d");
  let airUsed = false;
  let grains = [];
  const radiusOf = (amount) => Math.sqrt((amount * STEP) / Math.PI);

  function sizeAir() {
    const scale = layerScale(2);
    air.width = Math.round(root.clientWidth * scale);
    air.height = Math.round(window.innerHeight * scale);
    airCtx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function addGrain(x, y, vx, vy, amount) {
    if (reducedMotion) return;
    if (grains.length >= 420) {
      // enough in the air: the snow joins a lump that is already falling, so none of it gets lost
      const other = grains[(Math.random() * grains.length) | 0];
      if (amount && other.amount) {
        other.amount += amount;
        other.r = radiusOf(other.amount);
      }
      return;
    }
    // powder fades, real snow falls until it lands
    const span = amount ? 9 : 0.35 + Math.random() * 0.5;
    grains.push({
      x, y, vx, vy, amount,
      r: amount ? radiusOf(amount) * (0.75 + Math.random() * 0.4) : 0.4 + Math.random() * 0.6,
      life: span, span,
    });
  }

  // snow that comes off an edge. big amounts come down in bigger lumps, with some fine powder around them
  function shed(cap, i, amount, vx, vy) {
    if (reducedMotion) return;
    cap.spill += amount;
    const at = clamp(i, 0, cap.heights.length - 1);
    const x = cap.left + at * STEP;
    const y = cap.top + cap.edge[at] - Math.min(cap.heights[at], 6);
    const size = clamp(cap.spill / 5, 1.2, 20);
    while (cap.spill > size) {
      cap.spill -= size;
      const spread = 0.4 + Math.random() * 0.8;
      addGrain(x + (Math.random() - 0.5) * 8, y, vx * spread + (Math.random() - 0.5) * 30, vy * spread, size);
      if (Math.random() < 0.6) addGrain(x + (Math.random() - 0.5) * 12, y, vx * 0.6 * spread, vy * 0.7 * spread - 12, 0);
    }
  }

  function moveGrains(dt) {
    for (const g of grains) {
      const fromY = g.y;
      const drag = g.amount ? 0.4 : 3.2;
      g.vy += (g.amount ? 900 : 60) * dt;
      g.vx *= Math.exp(-drag * dt);
      g.vy *= Math.exp(-drag * dt);
      g.life -= dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      // it comes off the side of the window, so that it lands and doesn't fall forever next to the page
      const wall = root.clientWidth - 1;
      if (g.x < 1 || g.x > wall) {
        g.x = clamp(g.x, 1, wall);
        g.vx *= -0.2;
      }
      if (!g.amount || g.vy <= 0) continue;
      for (const cap of live) {
        const i = Math.round((g.x - cap.left) / STEP);
        if (i < 0 || i >= cap.heights.length || (cap.full[i] < 0.3 && !cap.floor)) continue;
        const surface = cap.top + cap.edge[i] - cap.heights[i];
        if (g.y < surface || (fromY > surface + 1 && !cap.floor)) continue;
        // a lump spreads over the few cells it covers
        const wide = Math.min(4, Math.round(g.r / STEP));
        const from = Math.max(0, i - wide);
        const to = Math.min(cap.heights.length - 1, i + wide);
        for (let k = from; k <= to; k++) cap.heights[k] += g.amount / (to - from + 1);
        disturb(cap);
        g.life = 0;
        break;
      }
    }
    grains = grains.filter((g) => g.life > 0);
  }

  // snowball: press on snow to scoop it up. it swings behind the pointer and grows while it rolls through snow.
  // let go in a swing and it flies, let go slowly and it stays where it is put

  const MOST = 1050; // about 33px from the middle to the outside, what comes after that falls off
  const GENTLE = 480; // hitting something faster than this breaks it
  let ball = null; // the one in the hand
  let thrown = [];

  // a few different ball shapes, each painted once in white, purple and blue
  const SHAPES = [0.07, 0.19, 0.31, 0.46, 0.58, 0.72, 0.85, 0.94];
  const REACH = 1.08; // the outline goes a little further out than the radius
  const painted = new Map();

  function ballPictures(seed) {
    if (!painted.has(seed)) {
      const size = Math.ceil(72 * dpr() * REACH);
      const r = size / 2 / REACH;
      const flat = (color) =>
        picture(size, (ctx) => {
          ctx.fillStyle = color;
          Snowman.outline(ctx, 0, 0, r, seed, 0);
          ctx.fill();
        });
      painted.set(seed, [flat("#ae35ff"), flat("#2631ff"), picture(size, (ctx) => Snowman.ball(ctx, 0, 0, r, seed))]);
    }
    return painted.get(seed);
  }

  const newBall = (x, y, amount) => ({
    x, y, vx: 0, vy: 0, amount, r: radiusOf(amount), seed: SHAPES[(Math.random() * SHAPES.length) | 0], gripX: 0, gripY: 0, tall: 0,
  });
  const foot = (b) => (b.man ? b.tall / 2 : b.r);

  // the snow under the ball sticks to it, all of it: along the whole way since the last step, not only at the end
  function scoop(b, fromX, fromY) {
    if (b.man) return;
    const reach = Math.max(b.r, 11) + 2;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - fromX, b.y - fromY) / 8));
    for (const cap of live) {
      if (Math.max(b.y, fromY) + reach < cap.top - cap.most || Math.min(b.y, fromY) - reach > cap.top + 10) continue;
      for (let s = 1; s <= steps; s++) {
        const x = fromX + ((b.x - fromX) * s) / steps - cap.left;
        const y = fromY + ((b.y - fromY) * s) / steps;
        if (y - reach > cap.top + 10) continue;
        const to = Math.min(cap.heights.length - 1, Math.floor((x + reach) / STEP));
        for (let i = Math.max(0, Math.ceil((x - reach) / STEP)); i <= to; i++) {
          const height = cap.heights[i];
          // nothing thin is left behind: once the ball is this low it takes the snow down to the edge
          const under = cap.top + cap.edge[i] - y - Math.sqrt(Math.max(0, reach * reach - (i * STEP - x) ** 2));
          const keep = under < 4 ? 0 : under;
          if (height <= keep) continue;
          cap.heights[i] = keep;
          disturb(cap);
          if (b.amount < MOST) b.amount += height - keep;
          else shed(cap, i, height - keep, clamp(b.vx * 0.3, -200, 200), -40);
        }
      }
    }
  }

  function burst(b, speed) {
    const count = clamp(Math.round(b.amount / 14), 6, 40);
    for (let k = 0; k < count; k++) {
      const angle = Math.random() * 6.283;
      const push = (0.25 + Math.random()) * clamp(speed * 0.28, 50, 330);
      addGrain(b.x + Math.cos(angle) * b.r * 0.6, b.y + Math.sin(angle) * b.r * 0.6,
        Math.cos(angle) * push + b.vx * 0.12, -Math.abs(Math.sin(angle)) * push, k % 3 ? 0 : 1.6);
    }
  }

  // against a wall the ball breaks up, and all of its snow drops down along the wall
  function shatter(b, speed) {
    const away = b.x < root.clientWidth / 2 ? 1 : -1;
    const count = clamp(Math.round(b.amount / 9), 5, 70);
    for (let k = 0; k < count; k++) {
      const angle = Math.random() * 6.283;
      const out = Math.sqrt(Math.random()) * b.r;
      addGrain(clamp(b.x + Math.cos(angle) * out, 2, root.clientWidth - 2), b.y + Math.sin(angle) * out,
        away * Math.random() ** 2 * clamp(speed * 0.2, 40, 260), b.vy * 0.25 + (Math.random() - 0.6) * 160, b.amount / count);
    }
    burst(b, speed);
  }

  function nudge(cap, distance) {
    if (reducedMotion) return;
    const parts = stacks.filter((s) => s.cap === cap).flatMap((s) => (s.arms ? [s.canvas, s.arms.canvas] : [s.canvas]));
    // moving a whole project card would mean painting it again, so there only the snow jumps
    if (!cap.floor && cap.depth < 9) parts.push(cap.el);
    if (cap.host !== cap.el && !cap.floor) parts.push(cap.canvas);
    for (const part of parts) {
      part.animate([{ translate: "0 0" }, { translate: `0 ${distance}px`, offset: 0.25 }, { translate: `0 ${-distance * 0.3}px`, offset: 0.6 }, { translate: "0 0" }], {
        duration: 380,
        easing: "ease-out",
      });
    }
  }

  function splat(b, cap, speed) {
    const n = cap.heights.length;
    const mid = (b.x - cap.left) / STEP;
    const wide = Math.max(2, (b.r * 1.15) / STEP);
    let total = 0;
    const share = [];
    for (let i = Math.max(0, Math.floor(mid - wide * 2.5)); i <= Math.min(n - 1, Math.ceil(mid + wide * 2.5)); i++) {
      const s = Math.exp(-(((i - mid) / wide) ** 2)) * (0.7 + Math.random() * 0.6);
      share.push([i, s]);
      total += s;
    }
    for (const [i, s] of share) cap.heights[i] += (b.amount * 0.85 * s) / total;
    disturb(cap);
    burst(b, speed);
    nudge(cap, clamp((b.r * speed) / 6000, 1, 6));
  }

  // balls and snowmen that were put down. each one stands on the edge it was put on, at a share of its width,
  // so it stays in place when the page changes size

  let stacks = [];

  function drawStack(s) {
    const { ctx, canvas, parts } = s;
    const man = s.look !== null;
    const base = Math.max(...parts.map((p) => p.r));
    const head = parts[parts.length - 1].r;
    const half = Math.ceil(man ? base * 3.3 : base * 1.5 + 4);
    const up = Math.ceil(Snowman.levels(parts)[parts.length - 1] + head * (man ? 2.2 : 1.1) + 4);
    s.half = half;
    s.up = up;
    const paint = (canvas, ctx, draw) => {
      const scale = dpr();
      const w = Math.round(half * 2 * scale);
      const h = Math.round((up + 6) * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        canvas.style.width = `${half * 2}px`;
        canvas.style.height = `${up + 6}px`;
      }
      canvas.style.left = `${s.x - half}px`;
      canvas.style.top = `${s.y - up}px`;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, half * 2, up + 6);
      ctx.translate(half, up);
      draw();
    };
    paint(canvas, ctx, () => Snowman.draw(ctx, parts, s.look, s.dressed, s.turn));
    if (!man) return;
    if (!s.arms) {
      // behind every snowman, so an arm never covers the one next to it
      const back = document.createElement("canvas");
      back.className = "snow-arms";
      yard.append(back);
      s.arms = { canvas: back, ctx: back.getContext("2d", small) };
    }
    paint(s.arms.canvas, s.arms.ctx, () => Snowman.arms(s.arms.ctx, parts, s.look, s.dressed, s.hug));
  }

  function placeStacks() {
    for (const s of stacks) {
      if (!s.cap.width) continue;
      s.x = s.cap.left + s.share * s.cap.width;
      s.y = s.cap.top;
      drawStack(s);
    }
    pairsDue = true;
  }

  function removeStack(s) {
    s.canvas.remove();
    s.arms?.canvas.remove();
    stacks = stacks.filter((other) => other !== s);
    pairsDue = true;
  }

  function squash(s) {
    for (const canvas of [s.canvas, s.arms?.canvas]) {
      canvas?.animate([{ scale: "1.07 0.92" }, { scale: "0.97 1.04", offset: 0.45 }, { scale: "1 1" }], { duration: 320, easing: "ease-out" });
    }
  }

  const partOf = (b, dx) => ({ r: b.r, dx, seed: b.seed });

  function putDown(b, goal) {
    let s = goal.stack;
    if (s) {
      const under = s.parts[s.parts.length - 1];
      s.parts.push(partOf(b, under.dx + clamp(goal.x - s.x - under.dx, -under.r * 0.25, under.r * 0.25)));
      if (s.parts.length === 3) {
        // three balls: they are pressed into shape, and it gets its face, arms and clothes
        s.look = Math.random();
        s.dressed = 0;
        s.turn = Snowman.turnOf(s.look);
        s.rough = s.parts;
        const snow = s.parts.reduce((sum, p) => sum + p.r * p.r, 0);
        s.shape = Snowman.build(s.look, clamp(Math.sqrt(snow / 1.88), 14, 32));
      }
    } else {
      const canvas = document.createElement("canvas");
      yard.append(canvas);
      s = {
        canvas, ctx: canvas.getContext("2d", small), cap: goal.cap, x: goal.x, y: goal.cap.top,
        share: (goal.x - goal.cap.left) / goal.cap.width,
        parts: b.man ? b.man.parts : [partOf(b, 0)],
        look: b.man ? b.man.look : null, turn: b.man?.turn, dressed: 1,
      };
      stacks.push(s);
      pairsDue = true;
      if (stacks.length > 60) breakStack(stacks[0], 0, 0);
    }
    drawStack(s);
    squash(s);
    for (let k = 0; k < 10; k++) addGrain(goal.x + (Math.random() - 0.5) * b.r * 2, goal.y + foot(b), (Math.random() - 0.5) * 130, -Math.random() * 50, 0);
  }

  // where a ball would rest: on a ball that has room on top, or else on an edge. "reach" is how far it may be
  // into the thing, since a hand doesn't stop at an edge
  function findRest(b, reach) {
    if (b.fragile || (!b.man && b.r < 7)) return null;
    let best = null;
    let near = Infinity;
    const low = b.y + foot(b);
    if (!b.man) {
      for (const s of stacks) {
        if (s.parts.length > 2) continue;
        const top = s.parts[s.parts.length - 1];
        const level = s.y - Snowman.levels(s.parts)[s.parts.length - 1];
        const gap = low - (level - top.r);
        if (Math.abs(b.x - s.x - top.dx) > top.r * 0.8 + 8 || gap < -18 || gap > b.r * reach) continue;
        if (Math.abs(gap) >= near) continue;
        near = Math.abs(gap);
        best = { stack: s, x: b.x, y: level - (top.r + b.r) * 0.84 };
      }
      if (best) {
        const under = best.stack.parts[best.stack.parts.length - 1];
        const mid = best.stack.x + under.dx;
        best.x = clamp(b.x, mid - under.r * 0.25, mid + under.r * 0.25);
        return best;
      }
    }
    for (const cap of live) {
      if (b.x < cap.left || b.x > cap.left + cap.width) continue;
      const gap = low - cap.top;
      if (gap < -18 || gap > foot(b) * reach || Math.abs(gap) >= near) continue;
      near = Math.abs(gap);
      best = { cap };
    }
    if (best) Object.assign(best, spotOn(b, best.cap));
    return best;
  }

  // a free spot on an edge: next to what already stands there, not inside of it
  function spotOn(b, cap) {
    const wide = b.man ? b.man.parts[0].r : b.r;
    const inset = Math.min(wide * 0.7, cap.width / 2);
    const inside = (x) => clamp(x, cap.left + inset, cap.left + cap.width - inset);
    let x = inside(b.x);
    for (const s of stacks) {
      const room = (s.parts[0].r + wide) * 0.92;
      if (s.cap !== cap || Math.abs(x - s.x) >= room) continue;
      const side = x < s.x ? -1 : 1;
      const beside = inside(s.x + side * room);
      x = Math.abs(beside - s.x) >= room - 1 ? beside : inside(s.x - side * room);
    }
    return { cap, x, y: cap.top - (b.man ? b.tall / 2 : b.r * 0.95) };
  }

  // hit too hard: it comes apart into its balls, and those break where they land
  function breakParts(parts, x, y, vx, vy) {
    const at = Snowman.levels(parts);
    parts.forEach((p, k) => {
      const b = newBall(x + p.dx, y - at[k], (p.r * p.r * Math.PI) / STEP);
      b.vx = vx * (0.35 + k * 0.2) + (Math.random() - 0.5) * 160;
      b.vy = Math.min(vy, 0) * 0.3 - 90 - Math.random() * 130 - k * 40;
      b.seed = p.seed;
      b.fragile = true;
      thrown.push(b);
      burst(b, 260);
    });
  }

  function breakStack(s, vx, vy) {
    removeStack(s);
    breakParts(s.parts, s.x, s.y, vx, vy);
  }

  function stackAt(x, y, slack) {
    for (let k = stacks.length - 1; k >= 0; k--) {
      const s = stacks[k];
      const at = Snowman.levels(s.parts);
      if (s.parts.some((p, n) => Math.hypot(x - s.x - p.dx, y - s.y + at[n]) < p.r + slack)) return s;
    }
    return null;
  }

  // the top ball comes off again, a finished snowman is lifted as a whole
  function lift(s, x, y) {
    const at = Snowman.levels(s.parts);
    let b;
    if (s.look !== null) {
      removeStack(s);
      s.hug = []; // it lets go of the others
      drawStack(s);
      const head = s.parts[2];
      b = newBall(s.x, 0, 0);
      b.tall = at[2] + head.r;
      b.y = s.y - b.tall / 2;
      b.man = { parts: s.parts, look: s.look, turn: s.turn, shown: s };
      b.r = s.parts[0].r;
      b.amount = s.parts.reduce((sum, p) => sum + (p.r * p.r * Math.PI) / STEP, 0);
      b.gripX = x - b.x;
      b.gripY = y - b.y;
      return b;
    }
    const p = s.parts.pop();
    b = newBall(s.x + p.dx, s.y - at[at.length - 1], (p.r * p.r * Math.PI) / STEP);
    b.seed = p.seed;
    if (s.parts.length) drawStack(s);
    else removeStack(s);
    return b;
  }

  function dressStacks(dt) {
    for (const s of stacks) {
      if (s.dressed >= 1) continue;
      s.dressed = Math.min(1, s.dressed + dt / 0.8);
      const t = 1 - (1 - Math.min(1, s.dressed * 2)) ** 3;
      s.parts = s.rough.map((p, k) => ({
        r: p.r + (s.shape[k].r - p.r) * t,
        dx: p.dx + (s.shape[k].dx - p.dx) * t,
        seed: p.seed,
      }));
      drawStack(s);
      if (s.dressed === 1) {
        squash(s);
        pairsDue = true;
      }
    }
  }

  // love: two snowmen side by side look at each other and hearts rise around them. everyone has one partner at
  // most, a couple stays together when a third one comes along, and that one waits for a fourth

  let pairs = [];
  let pairsDue = false;

  // a small heart in big pixels: r is red, w the shine, d the shade
  // it moves by itself as an element, so a couple costs nothing while nobody plays
  const heart = document.createElement("canvas");
  heart.width = 7;
  heart.height = 6;
  [".rr.rr.", "rwrrrrr", "rwrrrrd", ".rrrrd.", "..rrd..", "...d..."].forEach((row, y) => {
    [...row].forEach((dot, x) => {
      if (dot === ".") return;
      const ctx = heart.getContext("2d");
      ctx.fillStyle = { r: "#ff2f45", w: "#ffc2c8", d: "#b5142d" }[dot];
      ctx.fillRect(x, y, 1, 1);
    });
  });
  const heartPicture = heart.toDataURL();

  function addHeart(pair) {
    // who goes first is random every time, but after every second heart both had the same number
    if (pair.given++ % 2 === 0) pair.next = Math.random() < 0.5 ? 0 : 1;
    else pair.next = 1 - pair.next;
    const man = pair.both[pair.next];
    const wide = man.parts[0].r;
    // anywhere above the head, only not where this one's last heart came from
    let spot;
    do spot = (Math.random() * 2 - 1) * 0.95;
    while (Math.abs(spot - man.heartAt) < 0.45);
    man.heartAt = spot;
    const top = Snowman.levels(man.parts)[2] + man.parts[2].r;
    const size = [1.5, 2, 2, 2.5, 3][(Math.random() * 5) | 0];
    const el = document.createElement("img");
    el.src = heartPicture;
    el.alt = "";
    el.className = "snow-heart";
    el.width = 7 * size;
    el.height = 6 * size;
    el.style.left = `${clamp(man.x + spot * wide, 10, root.clientWidth - 10) - 3.5 * size}px`;
    el.style.top = `${man.y - top - Math.random() * 20 - 3 * size}px`; // above the face
    yard.append(el);
    const sway = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 6);
    const drift = (Math.random() - 0.5) * 22;
    const rise = 36 + Math.random() * 38;
    const turn = 0.4 + Math.random() * 0.3;
    el.animate(
      [
        { transform: "scale(0.2)", opacity: 1 },
        { transform: `translate(${sway}px, ${-rise * 0.15}px)`, opacity: 1, offset: 0.14 },
        { transform: `translate(${drift * 0.5 - sway}px, ${-rise * turn}px)`, opacity: 1, offset: turn },
        { transform: `translate(${drift}px, ${-rise}px)`, opacity: 0 },
      ],
      { duration: 1100 + Math.random() * 1100, fill: "forwards" },
    ).onfinish = () => el.remove();
  }

  function findPairs() {
    pairsDue = false;
    const men = stacks.filter((s) => s.look !== null && s.dressed >= 1 && s.cap.width);
    const close = [];
    men.forEach((a, k) => {
      for (const b of men.slice(k + 1)) {
        const far = Math.abs(a.x - b.x);
        if (Math.abs(a.y - b.y) > 12 || far > (a.parts[0].r + b.parts[0].r) * 1.5) continue;
        close.push({ both: [a, b], far: a.mate === b ? -1 : far });
      }
    });
    close.sort((p, q) => p.far - q.far);
    const before = pairs;
    const taken = new Set();
    pairs = [];
    for (const { both } of close) {
      if (both.some((s) => taken.has(s))) continue;
      both.forEach((s) => taken.add(s));
      const old = before.find((p) => p.both.includes(both[0]) && p.both.includes(both[1]));
      const pair = old || { both, due: 0.5, given: 0 };
      pairs.push(pair);
      if (!old) pair.fresh = 5; // six in a row right after they met, three each
    }
    findHugs(men);
    for (const s of stacks) s.mate = null;
    for (const { both: [a, b] } of pairs) {
      a.mate = b;
      b.mate = a;
    }
  }

  // everyone puts an arm around whoever stands next to them, also when they are not a couple
  function findHugs(men) {
    for (const s of men) {
      const hug = [-1, 1].map((side, k) => {
        const was = s.hug?.[k] || { t: 0, angle: 0, length: 0 };
        let next = null;
        for (const o of men) {
          const far = (o.x - s.x) * side;
          if (far <= 0 || Math.abs(o.y - s.y) > 12 || far > (o.parts[0].r + s.parts[0].r) * 1.5) continue;
          if (!next || far < (next.x - s.x) * side) next = o;
        }
        if (!next) return { ...was, to: 0 };
        // it reaches for the middle of their back
        const from = Snowman.shoulder(s.parts, side);
        const m = next.parts[1];
        const dx = (next.x + m.dx - s.x - from.x) * side;
        const dy = next.y - Snowman.levels(next.parts)[1] - s.y - from.y;
        return { t: was.t, to: 1, angle: Math.atan2(dy, dx), length: Math.min(Math.hypot(dx, dy), s.parts[0].r * 2.2) };
      });
      s.hug = hug;
      s.stale = true;
    }
  }

  function love(dt) {
    if (pairsDue) findPairs();
    for (const s of stacks) {
      if (s.look === null || s.dressed < 1) continue;
      const to = s.mate ? (s.mate.x < s.x ? -0.34 : 0.34) : Snowman.turnOf(s.look);
      const reaching = s.hug?.some((arm) => arm.t !== arm.to);
      if (s.turn === to && !reaching && !s.stale) continue;
      s.stale = false;
      const ease = 1 - Math.exp(-dt * 9);
      s.turn += (to - s.turn) * ease;
      if (Math.abs(to - s.turn) < 0.004) s.turn = to;
      for (const arm of s.hug || []) {
        arm.t += (arm.to - arm.t) * ease;
        if (Math.abs(arm.to - arm.t) < 0.004) arm.t = arm.to;
      }
      drawStack(s);
    }
    for (const pair of pairs) {
      const y = pair.both[0].y - window.scrollY;
      if (y < 0 || y > window.innerHeight + 200) continue;
      pair.due -= dt;
      if (pair.due > 0) continue;
      addHeart(pair);
      pair.due = pair.fresh > 0 ? 0.05 + Math.random() * 0.3 : 1.2 + Math.random() * 3.2;
      pair.fresh--;
    }
  }

  function land(b, cap, speed) {
    b.done = true;
    if (b.man) breakParts(b.man.parts, b.x, b.y + b.tall / 2, b.vx, -200);
    else splat(b, cap, speed);
  }

  // one step of a flying ball
  function fly(b, h) {
    const fromY = b.y + foot(b);
    b.vy += 1500 * h;
    b.x += b.vx * h;
    b.y += b.vy * h;
    const speed = Math.hypot(b.vx, b.vy);
    const low = b.y + foot(b);
    if (speed > GENTLE && !b.fragile) {
      const hit = stackAt(b.x, b.y, b.r * 0.7);
      if (hit) {
        breakStack(hit, b.vx, b.vy);
        if (b.man) return land(b, hit.cap, speed);
        shatter(b, speed);
        b.done = true;
        return;
      }
    } else if (b.vy > 0) {
      const rest = findRest(b, 0.2);
      if (rest?.stack) {
        b.goal = rest;
        return;
      }
    }
    if (b.vy > 0) {
      for (const cap of live) {
        const i = Math.round((b.x - cap.left) / STEP);
        if (i < 0 || i >= cap.heights.length) continue;
        const surface = cap.top + cap.edge[i] - cap.heights[i];
        if (low < surface || (fromY > surface + 3 && !cap.floor)) continue;
        if (speed < GENTLE && !b.fragile && (b.man || b.r >= 7)) b.goal = spotOn(b, cap);
        else land(b, cap, speed);
        return;
      }
    }
    const wall = b.r * 0.5;
    if (b.x >= wall && b.x <= root.clientWidth - wall) return;
    if (Math.abs(b.vx) > 260) {
      if (b.man) return land(b, floor, speed);
      shatter(b, speed);
      b.done = true;
    } else {
      b.x = clamp(b.x, wall, root.clientWidth - wall);
      b.vx = 0;
    }
  }

  function moveBalls(dt) {
    const steps = Math.ceil(dt / 0.011);
    const h = dt / steps;
    if (ball) {
      const x = pointer.x - ball.gripX;
      const y = pointer.y + window.scrollY - ball.gripY;
      for (let s = 0; s < steps; s++) {
        // a spring: heavier balls trail further behind the hand
        const stiff = Math.max(300, 620 - ball.r * 7);
        ball.vx += ((x - ball.x) * stiff - ball.vx * 34) * h;
        ball.vy += ((y - ball.y) * stiff - ball.vy * 34) * h;
        const fromX = ball.x;
        const fromY = ball.y;
        ball.x += ball.vx * h;
        ball.y += ball.vy * h;
        scoop(ball, fromX, fromY);
      }
    }
    for (const b of [...thrown]) {
      if (b.goal) {
        // the last bit is a soft slide into place
        if (b.goal.stack && (!stacks.includes(b.goal.stack) || b.goal.stack.parts.length > 2)) b.goal = null;
        else {
          const pull = 1 - Math.exp(-dt * 26);
          b.x += (b.goal.x - b.x) * pull;
          b.y += (b.goal.y - b.y) * pull;
          b.vx = b.vy = 0;
          if (Math.hypot(b.goal.x - b.x, b.goal.y - b.y) > 0.6) continue;
          putDown(b, b.goal);
          b.done = true;
          continue;
        }
      }
      for (let s = 0; s < steps && !b.done && !b.goal; s++) fly(b, h);
      if (Math.random() < 0.5) addGrain(b.x + (Math.random() - 0.5) * b.r, b.y, b.vx * 0.2, b.vy * 0.2, 0);
    }
    thrown = thrown.filter((b) => !b.done);
  }

  function drawBall(b, dt) {
    const speed = Math.hypot(b.vx, b.vy);
    airCtx.save();
    airCtx.translate(b.x, b.y - window.scrollY);
    if (b.man) {
      // it swings from the hand
      airCtx.translate(b.gripX, b.gripY);
      airCtx.rotate(clamp(b.vx / 2600, -0.4, 0.4));
      airCtx.translate(-b.gripX, b.tall / 2 - b.gripY);
      const { canvas, arms, half, up } = b.man.shown;
      airCtx.drawImage(arms.canvas, -half, -up, half * 2, up + 6);
      airCtx.drawImage(canvas, -half, -up, half * 2, up + 6);
      airCtx.restore();
      return;
    }
    b.r += (radiusOf(b.amount) - b.r) * Math.min(1, dt * 18);
    if (b.r < 1) return airCtx.restore();
    const angle = Math.atan2(b.vy, b.vx);
    const stretch = clamp(speed / 5200, 0, 0.2);
    // the same purple and blue edges as the title, further apart the faster it goes
    const split = clamp(speed / 260, 0, 1) * (1 + b.r * 0.07);
    const [purple, blue, white] = ballPictures(b.seed);
    const out = b.r * REACH;
    if (split > 0.3) {
      airCtx.drawImage(purple, -split - out, -split * 0.5 - out, out * 2, out * 2);
      airCtx.drawImage(blue, split - out, split * 0.5 - out, out * 2, out * 2);
    }
    airCtx.rotate(angle);
    airCtx.scale(1 + stretch, 1 - stretch);
    airCtx.rotate(-angle);
    airCtx.drawImage(white, -out, -out, out * 2, out * 2);
    airCtx.restore();
  }

  function drawAir(dt) {
    const busy = grains.length || ball || thrown.length;
    if (!busy && !airUsed) return;
    if (airUsed !== Boolean(busy)) air.style.display = busy ? "block" : "none";
    airUsed = Boolean(busy);
    const scroll = window.scrollY;
    airCtx.clearRect(0, 0, root.clientWidth, window.innerHeight);
    for (const g of grains) {
      const y = g.y - scroll;
      if (y < -20 || y > window.innerHeight + 20) continue;
      // powder shrinks instead of fading
      const size = g.amount ? g.r : g.r * Math.min(1, (g.life / g.span) * 2.5);
      airCtx.drawImage(dot, g.x - size, y - size, size * 2, size * 2);
    }
    for (const b of thrown) drawBall(b, dt);
    if (ball) drawBall(ball, dt);
  }

  // touched snow: it may slide, it has to be drawn again, and new snow waits a moment
  function disturb(cap) {
    cap.loose = cap.dirty = true;
    cap.wait = cap.floor ? 20 : 2;
    cap.settle = 10;
  }

  // one small step of the hand: x and y are where it is, dx and dy how far it moved, speedX and speedY how fast
  function brush(cap, x, y, dx, dy, speedX, speedY) {
    const { heights, full, packed, edge } = cap;
    const n = heights.length;
    const mid = Math.round(x / STEP);
    if (mid < -3 || mid > n + 2) return;
    const at = clamp(mid, 0, n - 1);
    if (y < edge[at] - heights[at] - 5 || y > edge[at] + 7) return;
    const way = dx < 0 ? -1 : 1;
    const grip = Math.min(1, Math.abs(dx) * 0.16);
    const poke = Math.min(1, Math.abs(dy) * 0.03);
    for (let i = Math.max(0, mid - 3); i <= Math.min(n - 1, mid + 3); i++) {
      // the hand only takes what it touches: snow lower than it stays, and so does a thin packed layer,
      // which wears off a little with every stroke
      packed[i] *= 1 - 0.05 * grip;
      const under = Math.min(edge[i] - y - 2, cap.most);
      const free = heights[i] - Math.max(full[i] * 0.22 * packed[i], under);
      if (free <= 0) continue;
      const reach = 1 - Math.abs(i - mid) / 4.5;
      const pushed = free * grip * reach;
      const dented = free * poke * reach * (1 - grip);
      heights[i] -= pushed + dented;
      // flicking upwards throws it in the air
      const up = dy < 0 ? clamp(-speedY / 900, 0, 0.8) : 0;
      const loose = (pushed + dented) * (0.1 + 0.9 * up);
      shed(cap, i, loose, clamp(speedX * 0.3, -300, 300), -30 - Math.min(420, Math.max(0, -speedY) * 0.5));
      // the rest lands in front of the hand, or to both sides when it is only poked
      const rest = 1 - loose / (pushed + dented || 1);
      for (const [amount, side] of [[pushed * rest, way], [(dented * rest) / 2, 1], [(dented * rest) / 2, -1]]) {
        if (!amount) continue;
        const to = mid + side * (3 + ((Math.random() * 4) | 0));
        if (to < 0 || to >= n) shed(cap, to, amount, side * 60, -20);
        else heights[to] += amount;
      }
      disturb(cap);
    }
  }

  // a knock from below: the snow above it hops and comes down again
  function knock(cap, clientX, power) {
    if (reducedMotion || !cap.width) return;
    const mid = (clientX - cap.el.getBoundingClientRect().left) / STEP;
    for (let i = 0; i < cap.heights.length; i++) {
      const near = Math.exp(-(((i - mid) / 13) ** 2));
      const hop = Math.max(0, cap.heights[i] - cap.full[i] * 0.2) * near * 0.6 * power;
      if (hop < 0.25) continue;
      cap.heights[i] -= hop;
      shed(cap, i, hop, (i - mid) * 3, -(110 + Math.random() * 130) * power);
      disturb(cap);
    }
    nudge(cap, 1.5 * power);
  }

  // piles that are too steep slide down, and piles that are too high spill over the edge
  function slide(cap) {
    const { heights, full, depth, most } = cap;
    const n = heights.length;
    const steep = STEP * 0.75;
    let moved = 0;
    for (let round = 0; round < 4; round++) {
      for (let k = 0; k < n - 1; k++) {
        const i = round % 2 ? n - 2 - k : k;
        const gap = heights[i] - heights[i + 1];
        const flow = (Math.abs(gap) - steep) * 0.3;
        if (flow < 0.01) continue;
        const from = gap > 0 ? i : i + 1;
        heights[from] -= flow;
        heights[gap > 0 ? i + 1 : i] += flow;
        moved += flow;
      }
    }
    for (let i = 0; i < n; i++) {
      // the round corners hold much less than the middle, and the floor packs what is too much
      const room = cap.floor ? most : most * Math.min(1, full[i] / (depth * 0.5)) + 0.4;
      const off = (heights[i] - room) * 0.14;
      if (off <= 0.01) continue;
      heights[i] -= off;
      if (!cap.floor) shed(cap, i, off, i < n / 2 ? -26 : 26, 0);
      moved += off;
    }
    cap.loose = moved > 0.05;
    cap.dirty = true;
  }

  function overSnow(x, y, slack) {
    return live.some((cap) => {
      const i = Math.round((x - cap.left) / STEP);
      if (i < 0 || i >= cap.heights.length || cap.heights[i] < 1) return false;
      const edge = cap.top + cap.edge[i];
      return y > edge - cap.heights[i] - 3 - slack && y < edge + 4 + slack;
    });
  }

  function sweep(dt) {
    if (!pointer.moved) return;
    pointer.moved = false;
    const { x, y, lastX, lastY } = pointer;
    const fresh = lastX === -999;
    const fromX = fresh ? x : lastX;
    const fromY = fresh ? y : lastY;
    pointer.lastX = x;
    pointer.lastY = y;
    if (ball) return;
    const under = !reducedMotion && (overSnow(x, y + window.scrollY, 0) || Boolean(stackAt(x, y + window.scrollY, 0)));
    if (under !== pointer.under) document.body.style.cursor = under ? "grab" : "";
    pointer.under = under;
    const steps = clamp(Math.ceil(Math.hypot(x - fromX, y - fromY) / 3), 1, 150);
    const speedX = (x - fromX) / Math.max(dt, 0.008);
    const speedY = (y - fromY) / Math.max(dt, 0.008);
    for (const cap of live) {
      const left = cap.left;
      const top = cap.top - window.scrollY;
      if (Math.min(y, fromY) > top + 20 || Math.max(y, fromY) < top - cap.most - 12) continue;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        brush(cap, fromX + (x - fromX) * t - left, fromY + (y - fromY) * t - top, (x - fromX) / steps, (y - fromY) / steps, speedX, speedY);
      }
    }
  }

  function tickCap(cap, dt, now) {
    // real time since the last look, so snow also comes back on things that were off screen, at no cost
    const gone = (now - cap.at) / 1000;
    cap.at = now;
    const { heights, full, packed } = cap;
    if (cap.loose) slide(cap);
    const waited = Math.min(cap.wait, gone);
    cap.wait -= waited;
    cap.grown += gone - waited;
    // it settles slowly, so a few redraws a second are enough
    if (cap.grown > 0.12) {
      for (let i = 0; i < heights.length; i++) {
        packed[i] = Math.min(1, packed[i] + cap.grown / cap.settle);
        const gap = full[i] - heights[i];
        if (Math.abs(gap) < 0.01) continue;
        // new snow fills the gaps and evens out the piles
        const step = ((full[i] + (cap.floor ? 14 : 1.5)) * cap.grown) / (cap.floor ? 30 : cap.settle);
        heights[i] += clamp(gap, -step, step);
        cap.dirty = true;
      }
      cap.grown = 0;
    }
    if (cap.dirty) {
      cap.dirty = false;
      drawCap(cap);
    }
  }

  // hands: press, hold and let go

  let press = null;

  function grab(e) {
    if (!isOn() || reducedMotion || e.button !== 0 || ball || e.target.closest(".site-header")) return;
    placeCaps();
    const x = e.clientX;
    const y = e.clientY + window.scrollY;
    const touch = e.pointerType === "touch";
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), snow: false, played: false };
    const stack = stackAt(x, y, touch ? 6 : 0);
    // a finger is wider than a cursor
    const snow = (touch ? [0, -12, 12] : [0]).some((off) => overSnow(x + off, y, touch ? 7 : 0));
    if (!stack && !snow) {
      const cap = caps.find((c) => c.el.contains(e.target));
      if (cap) {
        press.cap = cap;
        knock(cap, e.clientX, 1);
      }
      return;
    }
    press.snow = true;
    ball = stack ? lift(stack, x, y) : newBall(x, y, 0);
    scoop(ball, x, y);
    root.classList.add("snow-held");
  }

  function release(e, drop) {
    if (!press || (e && e.pointerId !== press.id)) return;
    const held = performance.now() - press.at;
    const moved = Math.hypot(pointer.x - press.x, pointer.y - press.y);
    if (press.cap && !drop) knock(press.cap, pointer.x, 0.6);
    if (ball) {
      // a plain click on a button's edge is still a click
      press.played = press.snow && (moved > 6 || held > 220);
      if (ball.amount > 7) {
        const speed = Math.hypot(ball.vx, ball.vy) || 1;
        const throwing = drop ? 0 : Math.min(1.15, 2400 / speed);
        ball.vx *= throwing;
        ball.vy *= throwing;
        ball.r = ball.man ? ball.r : radiusOf(ball.amount);
        // let go slowly on top of something: it is put there
        if (speed < 260 || drop) ball.goal = findRest(ball, 1.5);
        thrown.push(ball);
      } else {
        burst(ball, 100);
      }
      ball = null;
      root.classList.remove("snow-held");
    }
    const played = press.played;
    press = null;
    if (!played) return;
    // letting go of a snowball over a link must not open it
    const stop = (click) => {
      click.preventDefault();
      click.stopPropagation();
    };
    window.addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 60);
  }

  window.addEventListener("pointerdown", grab);
  window.addEventListener("pointerup", (e) => release(e, false));
  window.addEventListener("pointercancel", (e) => release(e, true));
  window.addEventListener("blur", () => release(null, true));
  // no text selection, link dragging or scrolling while there is snow in the hand
  document.addEventListener("mousedown", (e) => {
    if (!ball) return;
    e.preventDefault();
    getSelection().removeAllRanges();
  });
  document.addEventListener("dragstart", (e) => ball && e.preventDefault());
  document.addEventListener(
    "touchmove",
    (e) => {
      if (ball && e.cancelable && press?.snow) e.preventDefault();
    },
    { passive: false },
  );

  // where every edge is on the page
  let placed = 0;
  function placeCaps() {
    placed = performance.now();
    live = caps.filter((cap) => cap.width);
    for (const cap of live) {
      if (cap.floor) continue;
      const box = cap.el.getBoundingClientRect();
      cap.left = box.left;
      cap.top = box.top + window.scrollY;
    }
  }

  const grid = document.querySelector(".project-grid");
  const links = document.querySelector(".links");
  document.querySelectorAll(".hero-actions .btn").forEach((el) => addCap(el, el, 6));
  document.querySelectorAll(".project").forEach((el) => addCap(el, grid, 9));
  document.querySelectorAll(".media").forEach((el) => addCap(el, links, 4.5));

  // running

  let frame = 0;
  let last = 0;
  const isOn = () => root.classList.contains("winter");

  function run(now) {
    frame = requestAnimationFrame(run);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!reducedMotion) drawSky(dt, now);
    // reading positions makes the browser work out the page again, twice a second is plenty
    if ((pointer.moved || ball || thrown.length || grains.length) && now - placed > 500) placeCaps();
    sweep(dt);
    moveBalls(dt);
    dressStacks(dt);
    love(dt);
    moveGrains(dt);
    for (const cap of caps) if (cap.visible && cap.width) tickCap(cap, dt, now);
    drawAir(dt);
  }

  function layout() {
    if (!isOn()) return;
    sizeSky();
    sizeAir();
    findQuiet();
    caps.forEach((cap) => cap.floor || layCap(cap));
    layFloor();
    placeCaps();
    placeStacks();
    // with reduced motion the snow hangs still
    if (reducedMotion) drawSky(0, 0);
  }

  function apply() {
    const on = isOn();
    toggle.setAttribute("aria-checked", String(on));
    toggle.title = on ? "Turn the snow off" : "Turn the snow on";
    cancelAnimationFrame(frame);
    if (!on) {
      ball = null;
      thrown = [];
      grains = [];
      yard.querySelectorAll(".snow-heart").forEach((el) => el.remove());
      floor.heights.fill(0);
      floor.dirty = true;
      root.classList.remove("snow-held");
      document.body.style.cursor = "";
      return;
    }
    layout();
    lastScroll = window.scrollY;
    last = performance.now();
    frame = requestAnimationFrame(run);
  }

  toggle.addEventListener("click", () => {
    const on = root.classList.toggle("winter");
    try {
      localStorage.setItem("winter", on ? "on" : "off");
    } catch {}
    apply();
  });

  window.addEventListener(
    "pointermove",
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.moved = true;
    },
    { passive: true },
  );
  window.addEventListener(
    "pointerdown",
    (e) => {
      // a new touch starts somewhere else: don't sweep across everything in between
      if (e.pointerType === "touch") pointer.lastX = -999;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.moved = true;
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    pointer.lastX = -999;
  });

  window.addEventListener("resize", layout);
  if ("ResizeObserver" in window) new ResizeObserver(layout).observe(document.body);
  apply();
})();
