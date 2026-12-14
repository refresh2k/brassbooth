/**
 * Waiting veil: screen action for the waits we cannot fix — every
 * cloud reading (Tarot, Today, Chart), the Oracle generating an
 * answer, the palm photo under review. A full-screen canvas storm
 * (mist banks flowing over the screen plus lightning strikes) over
 * a soft CSS wash, with a short status caption, shown while the
 * work runs and removed the moment content lands (or fails).
 * Pointer-transparent, so it never blocks input; `role="status"`
 * so the caption still announces. A small looping illuminated-book
 * video pops up over the storm while the wait runs.
 *
 * Fixed positioning makes it cover the screen no matter which view
 * hosts it; mounting it inside the view root means leaving the tab
 * takes it away with no extra cleanup. The hide closure is
 * idempotent — every wait hides its own veil exactly once. One
 * veil per host: a second wait (Chart's interpretation and full
 * reading run together) replaces the first instead of stacking a
 * twin caption pill on it.
 *
 * The storm is theme-aware: bright violet fog and white-violet
 * bolts on the dark styles, deeper indigo fog and bolts on
 * Classic's parchment, so the effect reads in every Booth style.
 * Reduced motion (or no 2d context) parks the canvas — the CSS
 * mist stays as a still wash under the caption. Strikes stay
 * gentle: thin bolts, brief dim flash, never a strobe.
 */

function escapeVeilLabel(label: string): string {
  return label
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Inner markup for the veil; the label is HTML-escaped. Pure. */
export function veilMarkup(label: string): string {
  return (
    `<div class="waiting-veil-flash" aria-hidden="true"></div>` +
    `<div class="waiting-veil-mist" aria-hidden="true"></div>` +
    `<div class="waiting-veil-mist m2" aria-hidden="true"></div>` +
    `<canvas class="waiting-veil-storm" aria-hidden="true"></canvas>` +
    `<video class="waiting-veil-book" src="/booth/book-loop.mp4" poster="/booth/book-loop.jpg" preload="auto" muted loop playsinline aria-hidden="true"></video>` +
    `<p class="waiting-veil-caption">${escapeVeilLabel(label)}</p>`
  );
}

type FogColor = readonly [number, number, number];

interface FogBank {
  x: number;
  y: number;
  r: number;
  v: number;
  bob: number;
  phase: number;
  c: FogColor;
  a: number;
}

interface BoltPoint {
  x: number;
  y: number;
}

interface Bolt {
  path: BoltPoint[];
  twigs: BoltPoint[][];
  born: number;
  life: number;
}

/** Violet/teal fog for the dark styles, indigo/green for parchment. */
function fogPalette(light: boolean): FogColor[] {
  return light
    ? [
        [99, 80, 190],
        [46, 140, 118],
        [90, 120, 180],
      ]
    : [
        [150, 120, 255],
        [110, 230, 190],
        [120, 190, 255],
      ];
}

/**
 * Run the canvas storm until the returned stop runs (or the canvas
 * leaves the page, e.g. a newer veil replaced this one). Never
 * throws: a dead canvas leaves the CSS wash standing.
 */
function startStorm(canvas: HTMLCanvasElement): () => void {
  let raf = 0;
  let stopped = false;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
  };
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    ctx = null;
  }
  if (!ctx) return stop;
  const g: CanvasRenderingContext2D = ctx;
  const light = document.documentElement.dataset.theme === "classic";

  let w = 0;
  let h = 0;
  function resize(): void {
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    w = Math.max(1, Math.floor(canvas.clientWidth * scale));
    h = Math.max(1, Math.floor(canvas.clientHeight * scale));
    canvas.width = w;
    canvas.height = h;
  }
  window.addEventListener("resize", resize);
  resize();

  const palette = fogPalette(light);
  const banks: FogBank[] = Array.from({ length: 12 }, (_, i) => ({
    x: Math.random() * 1.4 - 0.2,
    y: Math.random(),
    r: 0.16 + Math.random() * 0.22,
    v: -(0.015 + Math.random() * 0.03),
    bob: 0.2 + Math.random() * 0.4,
    phase: Math.random() * Math.PI * 2,
    c: palette[i % palette.length],
    a: (light ? 0.1 : 0.12) + Math.random() * 0.07,
  }));

  const halo: FogColor = light ? [80, 60, 170] : [170, 150, 255];
  const core = light ? "70, 52, 143" : "245, 242, 255";
  const wash: FogColor = light ? [80, 60, 170] : [190, 170, 255];
  const washPeak = light ? 0.08 : 0.14;

  let bolt: Bolt | null = null;
  let nextStrike = performance.now() + 600 + Math.random() * 1200;

  function strike(now: number): void {
    const x0 = w * (0.06 + Math.random() * 0.88);
    const top = -h * 0.02;
    const bottom = h * (0.35 + Math.random() * 0.35);
    const segs = 12 + Math.floor(Math.random() * 6);
    const path: BoltPoint[] = [{ x: x0, y: top }];
    for (let i = 1; i <= segs; i++) {
      path.push({
        x: x0 + (Math.random() - 0.5) * w * 0.09,
        y: top + (bottom - top) * (i / segs),
      });
    }
    const twigs: BoltPoint[][] = [];
    const forks = 1 + Math.floor(Math.random() * 2);
    for (let f = 0; f < forks; f++) {
      const from = path[2 + Math.floor(Math.random() * (segs - 3))];
      const dir = Math.random() < 0.5 ? -1 : 1;
      const twig: BoltPoint[] = [{ x: from.x, y: from.y }];
      const len = 3 + Math.floor(Math.random() * 3);
      for (let i = 1; i <= len; i++) {
        twig.push({
          x: from.x + dir * ((w * 0.02 * i) / len) * (1 + Math.random()),
          y: from.y + h * 0.02 * i * (0.6 + Math.random() * 0.8),
        });
      }
      twigs.push(twig);
    }
    bolt = { path, twigs, born: now, life: 320 + Math.random() * 180 };
  }

  function trace(points: BoltPoint[]): void {
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      g.lineTo(points[i].x, points[i].y);
    }
    g.stroke();
  }

  function draw(now: number, dt: number): void {
    g.clearRect(0, 0, w, h);
    const span = Math.max(w, h);
    for (const b of banks) {
      b.x += b.v * dt;
      if (b.x < -0.25 - b.r) b.x = 1.25 + b.r;
      const bx = b.x * w;
      const by =
        (b.y + Math.sin((now / 1000) * b.bob + b.phase) * 0.03) * h;
      const br = b.r * span;
      const grad = g.createRadialGradient(bx, by, 0, bx, by, br);
      grad.addColorStop(0, `rgba(${b.c[0]}, ${b.c[1]}, ${b.c[2]}, ${b.a})`);
      grad.addColorStop(1, `rgba(${b.c[0]}, ${b.c[1]}, ${b.c[2]}, 0)`);
      g.fillStyle = grad;
      g.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    if (bolt) {
      const p = (now - bolt.born) / bolt.life;
      if (p >= 1) {
        bolt = null;
      } else {
        // Flicker decay: bright crack, flutter, gone.
        const env = (1 - p) * (0.55 + 0.45 * Math.sin(p * 28));
        g.fillStyle = `rgba(${wash[0]}, ${wash[1]}, ${wash[2]}, ${(washPeak * env).toFixed(3)})`;
        g.fillRect(0, 0, w, h);
        g.save();
        g.lineJoin = "round";
        g.lineCap = "round";
        g.shadowColor = `rgba(${halo[0]}, ${halo[1]}, ${halo[2]}, ${(0.55 * env).toFixed(3)})`;
        g.shadowBlur = 22;
        g.strokeStyle = `rgba(${halo[0]}, ${halo[1]}, ${halo[2]}, ${(0.55 * env).toFixed(3)})`;
        g.lineWidth = Math.max(3, w * 0.004);
        trace(bolt.path);
        for (const twig of bolt.twigs) trace(twig);
        g.shadowBlur = 0;
        g.strokeStyle = `rgba(${core}, ${(0.9 * env).toFixed(3)})`;
        g.lineWidth = Math.max(1.2, w * 0.0013);
        trace(bolt.path);
        for (const twig of bolt.twigs) trace(twig);
        g.restore();
      }
    }
  }

  let last = performance.now();
  const tick = (now: number): void => {
    if (stopped) return;
    // A newer veil (or a tab change) took this canvas off the page:
    // retire the loop instead of painting forever.
    if (!canvas.isConnected) {
      stop();
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (now >= nextStrike) {
      strike(now);
      nextStrike = now + 1100 + Math.random() * 2400;
    }
    draw(now, dt);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return stop;
}

/**
 * Show the veil over `host` with `label` as its status caption.
 * Returns the hide function; safe to call more than once.
 */
export function showWaitingVeil(
  host: HTMLElement,
  label: string,
): () => void {
  // One veil per host: a second wait replaces the first instead of
  // stacking a twin caption pill on it. The replaced veil's storm
  // retires itself when its canvas leaves the page.
  host.querySelectorAll(":scope > .waiting-veil").forEach((v) => v.remove());
  const veil = document.createElement("div");
  veil.className = "waiting-veil";
  veil.setAttribute("role", "status");
  veil.innerHTML = veilMarkup(label);
  host.append(veil);
  let stopStorm: () => void = () => {};
  try {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const canvas =
      veil.querySelector<HTMLCanvasElement>("canvas.waiting-veil-storm");
    if (!reduced && canvas) stopStorm = startStorm(canvas);
    // The book loop plays only when motion is allowed; reduced
    // motion keeps the poster as a still.
    const book = veil.querySelector("video.waiting-veil-book") as HTMLVideoElement | null;
    if (!reduced && book) void book.play().catch(() => {});
  } catch {
    // The static CSS wash stands in for the storm.
  }
  let hidden = false;
  return () => {
    if (hidden) return;
    hidden = true;
    stopStorm();
    veil.remove();
  };
}
