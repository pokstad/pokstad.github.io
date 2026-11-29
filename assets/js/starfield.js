// Drifting starfield: stars wander slowly and link to nearby stars like graph
// vertices, forming constellations that assemble and dissolve as they move.
// Now and then a random star sparkles briefly in one of the text accent colours
// (amber links, cyan readouts) before settling back to green.
(() => {
  const canvas = document.getElementById("starfield");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");

  const LINK_DIST = 140; // px: max distance at which two stars connect
  const SPEED = 12; // px per second, max drift speed
  const DENSITY = 1 / 7500; // stars per square px of viewport
  const MIN_STARS = 60;
  const MAX_STARS = 210;
  const SPARKLE_RATE = 2.5; // sparkles per second across the whole field
  const SPARKLE_MIN = 0.8; // s, shortest sparkle
  const SPARKLE_MAX = 1.6; // s, longest sparkle

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const css = getComputedStyle(document.documentElement);
  const color = css.getPropertyValue("--scenery").trim() || "#39ff6a";
  const SPARKLE_COLORS = [
    css.getPropertyValue("--accent").trim() || "#ffb547", // amber
    css.getPropertyValue("--readout").trim() || "#6fd3e0", // cyan
  ];

  let w = 0, h = 0, dpr = 1, rafId = 0, last = 0;
  const stars = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const target = Math.max(MIN_STARS, Math.min(MAX_STARS, Math.round(w * h * DENSITY)));
    while (stars.length < target) stars.push(makeStar());
    stars.length = target;
    for (const s of stars) {
      s.x = Math.min(s.x, w);
      s.y = Math.min(s.y, h);
    }
  }

  function makeStar() {
    const angle = Math.random() * Math.PI * 2;
    const speed = SPEED * (0.3 + Math.random() * 0.7);
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 0.6 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2, // twinkle offset
    };
  }

  function step(dt, now) {
    // Start new sparkles at random (Poisson-ish: chance scales with elapsed time).
    if (Math.random() < SPARKLE_RATE * dt) {
      const s = stars[Math.floor(Math.random() * stars.length)];
      if (s && !s.sparkle) {
        s.sparkle = {
          color: SPARKLE_COLORS[Math.floor(Math.random() * SPARKLE_COLORS.length)],
          start: now,
          dur: (SPARKLE_MIN + Math.random() * (SPARKLE_MAX - SPARKLE_MIN)) * 1000,
        };
      }
    }
    for (const s of stars) {
      if (s.sparkle && now - s.sparkle.start > s.sparkle.dur) s.sparkle = null;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      // Wrap around the edges so the field never empties.
      if (s.x < -LINK_DIST) s.x += w + 2 * LINK_DIST;
      else if (s.x > w + LINK_DIST) s.x -= w + 2 * LINK_DIST;
      if (s.y < -LINK_DIST) s.y += h + 2 * LINK_DIST;
      else if (s.y > h + LINK_DIST) s.y -= h + 2 * LINK_DIST;
    }
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 0.6;

    // Edges: connect every pair of stars closer than LINK_DIST, fading with distance.
    const maxSq = LINK_DIST * LINK_DIST;
    for (let i = 0; i < stars.length; i++) {
      const a = stars[i];
      for (let j = i + 1; j < stars.length; j++) {
        const b = stars[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > maxSq) continue;
        ctx.globalAlpha = (1 - Math.sqrt(dSq) / LINK_DIST) * 0.22;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Vertices: small twinkling stars.
    for (const s of stars) {
      ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t / 900 + s.phase);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sparkles: a brief swell of amber or cyan over the star, with a soft halo.
    for (const s of stars) {
      if (!s.sparkle) continue;
      const p = (t - s.sparkle.start) / s.sparkle.dur;
      if (p < 0 || p > 1) continue;
      const k = Math.sin(Math.PI * p); // 0 → 1 → 0
      ctx.fillStyle = s.sparkle.color;
      ctx.globalAlpha = 0.18 * k;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + 5 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9 * k;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + 0.9 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    step(dt, now);
    draw(now);
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    stop();
    if (reducedMotion.matches || document.hidden) {
      draw(0); // static constellation snapshot
      return;
    }
    last = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      if (!rafId) draw(0);
    }, 150);
  });
  document.addEventListener("visibilitychange", start);
  reducedMotion.addEventListener("change", start);

  resize();
  start();
})();
