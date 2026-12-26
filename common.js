const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// start at the top on reload, but keep #section deep links working
if (!location.hash) {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);
}

const year = String(new Date().getFullYear());
document.querySelectorAll(".js-year").forEach((el) => {
  el.textContent = year;
});

document.addEventListener("visibilitychange", () => {
  document.documentElement.classList.toggle("tab-hidden", document.hidden);
});

// clock

const clockEl = document.getElementById("clock");
if (clockEl) {
  const pre = clockEl.appendChild(document.createElement("span"));
  pre.className = "clock-side";
  pre.textContent = "it's";
  const strip = clockEl.appendChild(document.createElement("span"));
  strip.className = "digit-strip";
  const tz = clockEl.appendChild(document.createElement("span"));
  tz.className = "clock-side clock-tz";
  const post = clockEl.appendChild(document.createElement("span"));
  post.className = "clock-side";
  post.textContent = "for me";

  const digits = [];
  for (let i = 0; i < 8; i++) {
    const slot = strip.appendChild(document.createElement("span"));
    slot.className = "digit-slot";
    const reel = document.createElement("span");
    reel.className = "digit-reel";
    const cur = document.createElement("span");
    const next = document.createElement("span");
    reel.append(cur, next);
    slot.append(reel);
    digits.push({ cur, next, reel, anim: null });
  }

  const format = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Europe/Warsaw",
    timeZoneName: "short",
  });

  const setDigit = (d, ch, animate) => {
    if (d.cur.textContent === ch) return;
    if (d.anim) d.anim.finish();
    if (animate && !reducedMotion) {
      d.next.textContent = ch;
      d.anim = d.reel.animate(
        [{ transform: "translateY(0)" }, { transform: "translateY(-1em)" }],
        { duration: 340, easing: "cubic-bezier(0.33, 1, 0.68, 1)" },
      );
      d.anim.onfinish = () => {
        d.cur.textContent = d.next.textContent;
        d.next.textContent = "";
        d.anim = null;
      };
    } else {
      d.cur.textContent = ch;
    }
  };

  const setTime = (animate) => {
    const parts = format.formatToParts(new Date());
    const time = parts
      .filter((p) => p.type === "hour" || p.type === "minute" || p.type === "second" || p.value === ":")
      .map((p) => p.value)
      .join("");
    const zone = parts.find((p) => p.type === "timeZoneName");
    tz.textContent = zone ? zone.value : "";
    time.split("").forEach((ch, i) => setDigit(digits[i], ch, animate));
  };

  setTime(false);
  setInterval(() => setTime(true), 1000);
}

// text scramble: the noise is drawn on an aria-hidden overlay while the real text stays in
// place (transparent), so the layout never reflows and screen readers never read the noise

const CIPHER = "01<>/\\[]{}#$%&*+-=~?";
const scrambleTargets = new WeakMap();

function scrambleTarget(el) {
  let fx = scrambleTargets.get(el);
  if (fx) return fx;
  const real = document.createElement("span");
  real.className = "scramble-real";
  real.textContent = el.textContent.trim().replace(/\s+/g, " ");
  fx = document.createElement("span");
  fx.className = "scramble-fx";
  fx.setAttribute("aria-hidden", "true");
  el.replaceChildren(real, fx);
  el.classList.add("scramble");
  scrambleTargets.set(el, fx);
  return fx;
}

// effects leave selected text alone, so the highlight stays still
function isSelected(el) {
  const selection = getSelection();
  return !selection.isCollapsed && selection.containsNode(el, true);
}

function scrambleText(el, duration) {
  if (!el || reducedMotion || el.classList.contains("is-scrambling") || isSelected(el)) return;
  const fx = scrambleTarget(el);
  el.classList.add("is-scrambling");
  const final = Array.from(el.querySelector(".scramble-real").textContent);
  const start = performance.now();
  const run = (now) => {
    const t = (now - start) / duration;
    if (t >= 1 || isSelected(el)) {
      fx.textContent = "";
      el.classList.remove("is-scrambling");
      return;
    }
    const reveal = Math.floor(t * final.length);
    let out = "";
    for (let i = 0; i < final.length; i++) {
      const ch = final[i];
      out += i < reveal || ch === " " ? ch : CIPHER[(Math.random() * CIPHER.length) | 0];
    }
    fx.textContent = out;
    requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}

// glitch

document.querySelectorAll(".glitch-title").forEach((el) => {
  el.dataset.text = el.textContent;
});

function burstTitle(el) {
  if (!el || isSelected(el)) return;
  el.classList.add("burst");
  setTimeout(() => el.classList.remove("burst"), 560);
}

// selecting the title in the middle of a glitch ends it
document.addEventListener("selectionchange", () => {
  document.querySelectorAll(".glitch-title.burst").forEach((el) => {
    if (isSelected(el)) el.classList.remove("burst");
  });
});

function scheduleGlitch(fire) {
  if (reducedMotion) return;
  const next = () =>
    setTimeout(() => {
      if (!document.hidden) fire();
      next();
    }, 3500 + Math.random() * 4500);
  next();
}

// grain

const grain = document.createElement("div");
grain.className = "grain";
grain.setAttribute("aria-hidden", "true");
document.body.appendChild(grain);
