window.addEventListener("pageshow", (event) => {
  if (event.persisted && !location.hash) window.scrollTo(0, 0);
});

// section links scroll without putting #projects / #socials in the url
document.querySelectorAll('a[href^="#"]:not(.skip-link)').forEach((link) => {
  link.addEventListener("click", (event) => {
    const target = document.querySelector(link.getAttribute("href"));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  });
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

  const layer = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d");
  };

  const build = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(img.clientWidth * dpr));
    const h = Math.max(1, Math.round(img.clientHeight * dpr));
    if (!w || !h) return false;
    canvas.width = frame.width = w;
    canvas.height = frame.height = h;
    // cut the figure out of its black background, then make a purple and a blue copy of it
    const figure = layer(w, h);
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

  if (img.complete && img.naturalWidth) {
    build();
  } else {
    img.addEventListener("load", () => build(), { once: true });
  }

  const resizeDebounced = (() => {
    let t = 0;
    return () => {
      clearTimeout(t);
      t = setTimeout(build, 240);
    };
  })();
  window.addEventListener("resize", resizeDebounced);

  const burst = () => {
    if (!layers) return;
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
