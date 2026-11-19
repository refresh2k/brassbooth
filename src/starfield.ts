/** Faint starfield backdrop. Decorative only; renders one static frame when
 * the user prefers reduced motion. Never throws. */

export function mountStarfield(): void {
  try {
    const canvas = document.createElement("canvas");
    canvas.id = "starfield";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    interface Star {
      x: number;
      y: number;
      r: number;
      base: number;
      phase: number;
      speed: number;
      gold: boolean;
    }

    let stars: Star[] = [];
    let w = 0;
    let h = 0;

    function seed(): void {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      const count = Math.min(650, Math.floor((w * h) / 3800));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.4 + Math.random() * 1.3,
        base: 0.12 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
        speed: 0.2 + Math.random() * 0.7,
        gold: Math.random() < 0.08,
      }));
    }

    function draw(t: number): void {
      ctx!.clearRect(0, 0, w, h);
      for (const s of stars) {
        const tw = reduced ? 1 : 0.72 + 0.28 * Math.sin(s.phase + t * s.speed);
        ctx!.globalAlpha = s.base * tw;
        ctx!.fillStyle = s.gold ? "#c9a227" : "#e9e4d4";
        ctx!.beginPath();
        ctx!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
    }

    seed();
    window.addEventListener("resize", seed);

    if (reduced) {
      draw(0);
      return;
    }

    let raf = 0;
    const tick = (t: number): void => {
      draw(t / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    void raf;
  } catch {
    // Decorative only — the page must work without it.
  }
}
