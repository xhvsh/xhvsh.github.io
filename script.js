window.addEventListener("pageshow", (event) => {
  if (event.persisted && !location.hash) window.scrollTo(0, 0);
});

// a button, not a link, so the browser shows no address on hover
document.getElementById("see-projects").addEventListener("click", () => {
  document.getElementById("projects").scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
});

// deep links (e.g. /#projects from the 404 page) still land on the section, then the hash is dropped
if (location.hash) {
  window.addEventListener("load", () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ behavior: "instant" });
    history.replaceState(null, "", location.pathname + location.search);
  });
}

// project stats: the label is always there, only the number swaps in for the spinner
function loadStat(rowId, numberId, url, options, read) {
  const row = document.getElementById(rowId);
  const number = document.getElementById(numberId);
  if (!row || !number) return;
  const show = (value) => {
    number.textContent = Number.isFinite(value) ? value.toLocaleString("en-US") : "–";
    row.removeAttribute("aria-busy");
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  fetch(url, { ...options, signal: controller.signal })
    .then((r) => (r.ok ? read(r) : null))
    .then(show, () => show(null))
    .finally(() => clearTimeout(timeout));
}

loadStat("workshop-tag", "workshop-count", "/api/workshop", {}, async (r) => (await r.json()).subscribers);

loadStat("vs-stats", "vs-accounts", "/valorant-shop/api/stats", {}, async (r) => {
  const data = await r.json();
  return data.ok ? data.accounts : null;
});

// miaucraft player count: public players table, anon (publishable) key, count only
const sbKey = "sb_publishable_PxAxkWvN8EEiOt_MOSzMqA_ZmRG4oqF";
loadStat(
  "mc-stats",
  "mc-players",
  "https://qxgpsutkthtuejjrnywg.supabase.co/rest/v1/players?select=id&hidden=eq.false&merged_into=is.null",
  { method: "HEAD", headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: "count=exact" } },
  (r) => parseInt((r.headers.get("content-range") || "").split("/")[1], 10),
);

// kickers decode once on load; the lede stays readable immediately
[...document.querySelectorAll(".section-kicker")].forEach((el, i) => {
  setTimeout(() => scrambleText(el, 700), 420 + i * 150);
});

const heroTitle = document.querySelector(".hero h1");

function avatarGlitch() {
  const holder = document.querySelector(".hero-avatar");
  const img = holder && holder.querySelector("img");
  if (!holder || !img || reducedMotion) return null;
  const canvas = document.createElement("canvas");
  canvas.className = "avatar-fx";
  canvas.setAttribute("aria-hidden", "true");
  holder.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const frame = document.createElement("canvas");
  const fctx = frame.getContext("2d");
  let layers = null;

  const layer = (w, h, options) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d", options);
  };

  const build = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(img.clientWidth * dpr));
    const h = Math.max(1, Math.round(img.clientHeight * dpr));
    if (!w || !h) return false;
    canvas.width = frame.width = w;
    canvas.height = frame.height = h;
    // cut the figure out of its black background, then make a purple and a blue copy of it
    const figure = layer(w, h, { willReadFrequently: true });
    figure.drawImage(img, 0, 0, w, h);
    const image = figure.getImageData(0, 0, w, h);
    const px = image.data;
    for (let i = 0; i < px.length; i += 4) {
      const a = Math.max(px[i], px[i + 1], px[i + 2]);
      if (a) for (let c = 0; c < 3; c++) px[i + c] = (px[i + c] * 255) / a;
      px[i + 3] = a;
    }
    figure.putImageData(image, 0, 0);
    const tint = (color) => {
      const copy = layer(w, h);
      copy.drawImage(figure.canvas, 0, 0);
      copy.globalCompositeOperation = "source-in";
      copy.fillStyle = color;
      copy.fillRect(0, 0, w, h);
      return copy.canvas;
    };
    const accents = getComputedStyle(document.documentElement);
    layers = {
      figure: figure.canvas,
      purple: tint(accents.getPropertyValue("--accent-1").trim()),
      blue: tint(accents.getPropertyValue("--accent-2").trim()),
    };
    return true;
  };


  const resizeDebounced = (() => {
    let t = 0;
    return () => {
      clearTimeout(t);
      t = setTimeout(() => layers && build(), 240);
    };
  })();
  window.addEventListener("resize", resizeDebounced);

  // the layers are made for the first glitch, not while the page is still loading
  const burst = () => {
    if (!img.complete || !img.naturalWidth) return;
    if (!layers && !build()) return;
    const w = canvas.width;
    const h = canvas.height;
    const start = performance.now();
    const duration = 520;
    const run = (now) => {
      const e = Math.max(0, 1 - (now - start) / duration);
      if (e <= 0 || !w || !h) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const jy = () => (Math.random() - 0.5) * e * h * 0.025;
      const split = e * w * (0.018 + Math.random() * 0.02);
      fctx.fillStyle = "#000";
      fctx.fillRect(0, 0, w, h);
      fctx.drawImage(layers.purple, -split, jy());
      fctx.drawImage(layers.blue, split, jy());
      fctx.drawImage(layers.figure, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(frame, 0, 0);
      const tears = 2 + ((Math.random() * 4) | 0);
      for (let i = 0; i < tears; i++) {
        const sy = (Math.random() * (h - 4)) | 0;
        const sh = Math.max(2, Math.random() * h * 0.08);
        const dx = (Math.random() - 0.5) * w * 0.16 * e;
        ctx.drawImage(frame, 0, sy, w, sh, dx, sy, w, sh);
      }
      if (Math.random() < 0.6) {
        const bw = w * (0.12 + Math.random() * 0.18);
        const bh = h * (0.08 + Math.random() * 0.12);
        const sx = Math.random() * Math.max(1, w - bw);
        const sy = Math.random() * Math.max(1, h - bh);
        ctx.drawImage(
          frame,
          sx,
          sy,
          bw,
          bh,
          sx + (Math.random() - 0.5) * w * 0.12,
          sy + jy(),
          bw,
          bh,
        );
      }
      requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  };

  return burst;
}

const avatarBurst = avatarGlitch();

scheduleGlitch(() => {
  burstTitle(heroTitle);
  if (avatarBurst) avatarBurst();
});

// social tiles: the extra shapes each hover needs, and when it plays

const TILE_FX = {
  discord: 4,
  instagram: 1,
  medal: 5,
  youtube: 1,
  twitch: 2,
  github: 60,
  "t.me": 13,
  steam: 3,
  spotify: 10,
  tiktok: 3,
  namemc: 5,
  modrinth: 8,
};

const FADE_MS = 380;
const tiles = [...document.querySelectorAll(".media")];
const fadeTimers = new Map();
const logoEase = new Map();

// eight soft beats for the spotify bars, the same on both sides. k counts away from the logo:
// further out the bars are shorter and the beat arrives later
function songFrames(k) {
  const frames = 96;
  return Array.from({ length: frames + 1 }, (_, i) => {
    const at = i / frames;
    const beat = (0.5 + 0.5 * Math.cos(2 * Math.PI * (at * 8 - k * 0.13))) ** 1.6;
    const drift = 0.5 + 0.5 * Math.sin(2 * Math.PI * (at * (2 + (k % 3)) + k * 0.31));
    const level = (0.24 + 0.46 * beat + 0.3 * drift) * (0.95 - k * 0.14);
    return { transform: `scaleY(${level.toFixed(3)})` };
  });
}

// puts one short animation over whatever the logo is doing, starting from how it looks right now.
// "to" is where it ends; left empty it blends into the animation still running underneath
function easeLogo(tile, to, duration) {
  const img = tile.querySelector("img");
  const { transform, translate, filter, opacity } = getComputedStyle(img);
  logoEase.get(tile)?.cancel();
  const hidden = to.opacity === 1 && opacity < 0.5; // something stands in for the logo: let it fade first
  logoEase.set(
    tile,
    img.animate([{ transform, translate, filter, opacity }, to], {
      duration: hidden ? 220 : duration,
      delay: hidden ? 140 : 0,
      easing: "ease-out",
      fill: to.opacity === 1 ? "both" : "backwards",
    }),
  );
}

function startTile(tile) {
  if (tile.classList.contains("is-on")) return;
  clearTimeout(fadeTimers.get(tile));
  if (!reducedMotion) {
    if (tile.classList.contains("is-live")) {
      // telegram's plane crosses over off screen halfway through its loop, so a return skips to the glide
      if (tile.hostname === "t.me") {
        tile.querySelector("img").getAnimations().forEach((a) => {
          if (a.animationName) a.currentTime = Math.max(a.currentTime, 1050);
        });
      }
      easeLogo(tile, {}, 120);
      // instagram's like plays once. if it is over (the heart is gone by 1.32s), coming back starts a new one
      if (tile.hostname.includes("instagram")) {
        const like = tile.querySelector("img").getAnimations().find((a) => a.animationName === "s-liked");
        if (!like || like.currentTime > 1320) {
          tile.classList.remove("is-live");
          void tile.offsetWidth; // makes the browser notice, so the animations start over
        }
      }
    } else {
      tile.querySelectorAll(".fx-spotify i").forEach((bar, i) => {
        bar.animate(songFrames(i % 5), { duration: 4800, iterations: Infinity });
      });
    }
  }
  tile.classList.add("is-on", "is-live");
}

function stopTile(tile) {
  if (!tile.classList.contains("is-on")) return;
  if (!reducedMotion) easeLogo(tile, { transform: "none", translate: "none", filter: "none", opacity: 1 }, 260);
  tile.classList.remove("is-on");
  fadeTimers.set(
    tile,
    setTimeout(() => {
      tile.classList.remove("is-live");
      logoEase.get(tile)?.cancel();
      tile.querySelectorAll(".fx-spotify i").forEach((bar) => bar.getAnimations().forEach((a) => a.cancel()));
    }, FADE_MS),
  );
}

function playTile(tile) {
  tiles.forEach((other) => other !== tile && stopTile(other));
  if (tile) startTile(tile);
}

// where the circle opens from. left alone while one is still on screen, or it would jump
function openFrom(tile, x, y) {
  if (tile.classList.contains("is-live")) return;
  const { width, height } = tile.getBoundingClientRect();
  tile.style.setProperty("--x", `${x}px`);
  tile.style.setProperty("--y", `${y}px`);
  tile.style.setProperty("--reach", `${Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 55}px`);
}

function buildDetails(tile) {
  const name = Object.keys(TILE_FX).find((key) => tile.hostname.includes(key));
  if (name) {
    const fx = document.createElement("span");
    fx.className = `fx fx-${name.replace(".", "")}`;
    fx.setAttribute("aria-hidden", "true");
    for (let i = 0; i < TILE_FX[name]; i++) {
      const bit = fx.appendChild(document.createElement("i"));
      bit.style.setProperty("--i", i);
      bit.style.setProperty("--l", [0.18, 0.4, 0.7, 1][(Math.random() * 4) | 0]);
      bit.style.setProperty("--m", Math.random().toFixed(2));
    }
    if (name === "twitch") fx.firstChild.textContent = "LIVE";
    tile.prepend(fx);
  }
}

// the details are only made once the section gets close, so they don't slow down the first load
if ("IntersectionObserver" in window) {
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      near.disconnect();
      tiles.forEach(buildDetails);
    },
    { rootMargin: "300px" },
  );
  near.observe(document.querySelector(".links"));
} else {
  tiles.forEach(buildDetails);
}

tiles.forEach((tile) => {
  tile.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch") return;
    const box = tile.getBoundingClientRect();
    openFrom(tile, event.clientX - box.left, event.clientY - box.top);
    playTile(tile);
  });
  tile.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") stopTile(tile);
  });
  tile.addEventListener("focus", () => {
    if (!tile.matches(":focus-visible")) return;
    openFrom(tile, tile.offsetWidth / 2, tile.offsetHeight / 2);
    playTile(tile);
  });
  tile.addEventListener("blur", () => stopTile(tile));
});

// nothing to hover with: once the socials are on screen the tiles play one after another, a single round.
// tapping one plays it and ends the round
const links = document.querySelector(".links");
if (links && !reducedMotion && "IntersectionObserver" in window && window.matchMedia("(hover: none)").matches) {
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    playTile(null);
  };
  const step = (i) => {
    playTile(tiles[i]);
    timer = setTimeout(() => (i + 1 < tiles.length ? step(i + 1) : stop()), 2300);
  };
  new IntersectionObserver(
    ([entry]) => {
      stop();
      if (entry.isIntersecting) timer = setTimeout(step, 500, 0);
    },
    { threshold: 0.4 },
  ).observe(links);
  links.addEventListener("pointerdown", (event) => {
    const tile = event.target.closest(".media");
    if (!tile) return;
    stop();
    playTile(tile);
    timer = setTimeout(stop, 2300);
  });
}
