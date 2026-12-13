/**
 * Stargate rotary birth dial: concentric rings — outer year, then
 * month, day, hour, minute innermost. Drag to rotate, tap any value
 * to spin it to the top marker, arrow keys to step, or click the
 * center readout to type MM/DD/YYYY. The app is 18+, so the year
 * ring ends at the current year minus 18.
 */

export interface DialValue {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

interface RingDef {
  key: keyof DialValue;
  min: number;
  max: number;
  radius: number;
  labelEvery: number;
  format: (v: number) => string;
}

const NS = "http://www.w3.org/2000/svg";
const C = 200;
const GOLD = "#c9a227";
const GOLD_LIGHT = "#e6c87a";
const DIM = "#8a8fa3";
const MIN_YEAR = 1900;

/**
 * Latest dial year: the current year, computed from the clock — never
 * hardcoded. Under-18 birthdays can be picked; the wheel's age check
 * (not the ring) is the gate.
 */
export function dialMaxYear(now: Date = new Date()): number {
  return now.getFullYear();
}

const MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

function daysIn(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function parseDialMoment(s: string, maxYear: number): DialValue {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{1,2})$/);
  if (!m) throw new Error("Type your date and time of birth as MM/DD/YYYY HH:MM.");
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  if (year < MIN_YEAR || year > maxYear) {
    throw new Error(`Year must be ${MIN_YEAR}–${maxYear}.`);
  }
  if (month < 1 || month > 12) throw new Error("Month must be between 01 and 12.");
  const max = daysIn(year, month);
  if (day < 1 || day > max) {
    throw new Error(`${MONTHS[month - 1]} ${year} has ${max} days.`);
  }
  if (hour < 0 || hour > 23) throw new Error("Hour must be between 00 and 23.");
  if (minute < 0 || minute > 59) throw new Error("Minute must be between 00 and 59.");
  return { year, month, day, hour, minute };
}

/**
 * Which option index sits under a tap, from the tap's screen angle
 * (atan2 degrees, y-down) and the ring's current rotation. Pure.
 */
export function indexFromTap(
  screenDeg: number,
  rotationDeg: number,
  count: number,
): number {
  const step = 360 / count;
  const raw = Math.round((screenDeg - rotationDeg + 90) / step);
  return ((raw % count) + count) % count;
}

function el(tag: string, attrs: Record<string, string> = {}): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node as SVGElement;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// Roomier label sizes on phone viewports; desktop unchanged.
const ROOMY =
  typeof window !== "undefined" &&
  window.matchMedia("(max-width: 560px)").matches;
const LABEL_SIZE = ROOMY ? "17" : "9.5";
const HIGHLIGHT_SIZE = ROOMY ? "19" : "12";
const READOUT_DATE_SIZE = ROOMY ? "18" : "15";
const READOUT_TIME_SIZE = ROOMY ? "15" : "13";

/**
 * Ring position used only while the dial is EMPTY (no value chosen
 * yet): January gives the day ring its full 1-31 range. This is not
 * a preset - getValue() returns null until the visitor sets a value.
 */
const EMPTY_HOME: DialValue = { year: 2000, month: 1, day: 1, hour: 0, minute: 0 };

export function mountStargateDial(
  container: HTMLElement,
  initial: DialValue | null,
  onChange?: (v: DialValue) => void,
  opts: { orbit?: boolean } = {},
): { getValue: () => DialValue | null; setValue: (v: DialValue) => void } {
  if (ROOMY) return mountTouchDial(container, initial, onChange);
  const maxYear = dialMaxYear();
  let hasValue = initial !== null;
  const start = initial ?? EMPTY_HOME;
  const value: DialValue = {
    ...start,
    year: Math.min(Math.max(start.year, MIN_YEAR), maxYear),
  };
  const svg = el("svg", {
    viewBox: "0 0 400 400",
    role: "group",
    "aria-label": "Birth date and time dial",
  }) as unknown as SVGSVGElement;
  svg.classList.add("stargate");

  const defs = (): RingDef[] => [
    { key: "year", min: MIN_YEAR, max: maxYear, radius: 184, labelEvery: 10, format: String },
    { key: "month", min: 1, max: 12, radius: 151, labelEvery: 1, format: (v) => MONTHS[v - 1] },
    { key: "day", min: 1, max: daysIn(value.year, value.month), radius: 119, labelEvery: 1, format: String },
    { key: "hour", min: 0, max: 23, radius: 88, labelEvery: 3, format: (v) => pad(v) },
    { key: "minute", min: 0, max: 59, radius: 59, labelEvery: 5, format: (v) => pad(v) },
  ];

  const groups = new Map<keyof DialValue, SVGGElement>();
  /** Continuous applied rotation per ring (clockwise degrees). */
  const rots = new Map<keyof DialValue, number>();
  const readout = el("g", {
    class: "dial-readout",
    tabindex: "0",
    role: "button",
    "aria-label": "Type the date directly",
  });
  readout.append(
    el("rect", {
      x: String(C - 60),
      y: String(C - 22),
      width: "120",
      height: "44",
      fill: "transparent",
      rx: "8",
    }),
  );
  const readoutText = el("text", {
    x: String(C),
    y: String(C),
    "text-anchor": "middle",
  });
  readout.append(readoutText);
  const dateSpan = document.createElementNS(NS, "tspan");
  dateSpan.setAttribute("x", String(C));
  dateSpan.setAttribute("dy", "-7");
  dateSpan.setAttribute("font-size", READOUT_DATE_SIZE);
  dateSpan.setAttribute("fill", GOLD_LIGHT);
  const timeSpan = document.createElementNS(NS, "tspan");
  timeSpan.setAttribute("x", String(C));
  timeSpan.setAttribute("dy", "21");
  timeSpan.setAttribute("font-size", READOUT_TIME_SIZE);
  timeSpan.setAttribute("fill", GOLD);
  readoutText.append(dateSpan, document.createTextNode(" "), timeSpan);

  function countOf(def: RingDef): number {
    return def.max - def.min + 1;
  }

  function clampDay(): void {
    const max = daysIn(value.year, value.month);
    if (value.day > max) value.day = max;
  }

  function refreshReadout(): void {
    if (!hasValue) {
      dateSpan.textContent = "--/--/----";
      timeSpan.textContent = "--:--";
      return;
    }
    dateSpan.textContent =
      `${pad(value.month)}/${pad(value.day)}/${value.year}`;
    timeSpan.textContent = `${pad(value.hour)}:${pad(value.minute)}`;
  }

  function labelAt(
    layer: SVGGElement,
    def: RingDef,
    i: number,
    size: string,
    fill: string,
    weight?: string,
  ): void {
    const n = countOf(def);
    const step = 360 / n;
    const a = ((90 - i * step) * Math.PI) / 180;
    const lx = C + (def.radius + 2) * Math.cos(a);
    const ly = C - (def.radius + 2) * Math.sin(a);
    const t = el("text", {
      x: lx.toFixed(1),
      y: (ly + 3).toFixed(1),
      "text-anchor": "middle",
      "font-size": size,
      fill,
      "data-i": String(i),
    });
    if (weight) t.setAttribute("font-weight", weight);
    t.textContent = def.format(def.min + ((i % n) + n) % n);
    layer.append(t);
  }

  /** Roomy window: big selected value, neighbors where they fit. */
  function paintWindow(def: RingDef, idx: number): void {
    const g = groups.get(def.key)!;
    const layer = g.querySelector(".dial-labels")!;
    layer.replaceChildren();
    const n = countOf(def);
    // Neighbors only where angular spacing fits text (not year/minute).
    const showNeighbors = def.key === "month" || def.key === "day" || def.key === "hour";
    const at = (offset: number): void => {
      const i = (((idx + offset) % n) + n) % n;
      const dist = Math.abs(offset);
      if (dist === 0) labelAt(layer as unknown as SVGGElement, def, i, "26", GOLD_LIGHT, "600");
      else if (dist === 1 && showNeighbors) labelAt(layer as unknown as SVGGElement, def, i, "17", GOLD);
    };
    for (const o of [-1, 0, 1]) at(o);
    // Sparse context on dense rings, kept clear of the selection.
    if (def.key === "year" || def.key === "minute") {
      const hide = def.key === "year" ? 6 : 5;
      for (let i = 0; i < n; i += def.key === "year" ? 10 : 5) {
        const d = Math.min((i - idx + n) % n, (idx - i + n) % n);
        if (d < hide) continue;
        labelAt(layer as unknown as SVGGElement, def, i, "13", DIM);
      }
    }
    applyRotation(def, false);
  }

  const paintedIdx = new Map<keyof DialValue, number>();

  function paintCurrent(def: RingDef): void {
    const g = groups.get(def.key)!;
    const n = countOf(def);
    const idx = (((value[def.key] - def.min) % n) + n) % n;
    if (ROOMY) {
      paintWindow(def, idx);
      paintedIdx.set(def.key, idx);
      return;
    }
    g.querySelectorAll("text[data-i]").forEach((t) => {
      const on = hasValue && Number((t as SVGTextElement).dataset.i) % n === idx;
      t.setAttribute("fill", on ? GOLD_LIGHT : DIM);
      t.setAttribute("font-size", on ? HIGHLIGHT_SIZE : LABEL_SIZE);
    });
  }

  function applyRotation(def: RingDef, animate: boolean): void {
    const g = groups.get(def.key)!;
    const r = rots.get(def.key) ?? 0;
    g.style.transition = animate ? "transform 0.25s ease" : "none";
    g.style.transformOrigin = `${C}px ${C}px`;
    g.style.transform = `rotate(${r.toFixed(2)}deg)`;
    // Counter-rotate every label so text stays horizontal anywhere
    // on the ring; labels glide in sync during animated spins.
    g.classList.toggle("notrans", !animate);
    g.querySelectorAll("text[data-i]").forEach((t) => {
      (t as unknown as SVGTextElement).style.transform =
        `rotate(${(-r).toFixed(2)}deg)`;
    });
  }

  /** Ease rotation to the value via the shortest path (no long spins). */
  function settle(def: RingDef, animate: boolean): void {
    const n = countOf(def);
    const step = 360 / n;
    const desired = -(value[def.key] - def.min) * step;
    const current = rots.get(def.key) ?? desired;
    const delta = ((((desired - current + 540) % 360) + 360) % 360) - 180;
    rots.set(def.key, current + delta);
    applyRotation(def, animate);
    paintCurrent(def);
  }

  function syncDayRing(): void {
    const dayDef = defs().find((d) => d.key === "day")!;
    buildRing(dayDef);
    settle(dayDef, false);
  }

  function commit(): void {
    hasValue = true;
    refreshReadout();
    paintCurrent(defs().find((d) => d.key === "day")!);
    onChange?.({ ...value });
  }

  function buildRing(def: RingDef): void {
    const shell = el("g", {
      class: "dial-ring",
      tabindex: "0",
      role: "slider",
      "aria-label": def.key,
      "data-ring": def.key,
    }) as unknown as SVGGElement;
    const old = svg.querySelector(`[data-ring="${def.key}"]`);
    if (old) old.remove();
    const n = countOf(def);
    const step = 360 / n;
    shell.append(
      el("circle", {
        cx: String(C),
        cy: String(C),
        r: String(def.radius),
        fill: "none",
        stroke: "rgba(201,162,39,0.07)",
        "stroke-width": "22",
        "pointer-events": "stroke",
        class: "dial-band",
      }),
    );
    shell.append(
      el("path", {
        d: `M ${C - 5} ${C - def.radius - 14} L ${C + 5} ${C - def.radius - 14} L ${C} ${C - def.radius - 6} Z`,
        fill: GOLD,
        class: "dial-marker",
      }),
    );
    const rotor = el("g", { class: "dial-rotor" }) as unknown as SVGGElement;
    for (let i = 0; i < n; i++) {
      const a = ((90 - i * step) * Math.PI) / 180;
      const tx = C + (def.radius - 13) * Math.cos(a);
      const ty = C - (def.radius - 13) * Math.sin(a);
      const tx2 = C + (def.radius - 7) * Math.cos(a);
      const ty2 = C - (def.radius - 7) * Math.sin(a);
      rotor.append(
        el("line", {
          x1: tx.toFixed(1), y1: ty.toFixed(1),
          x2: tx2.toFixed(1), y2: ty2.toFixed(1),
          stroke: GOLD, "stroke-width": "1", opacity: "0.5",
        }),
      );
      if (!ROOMY && (i % def.labelEvery === 0 || def.min + i === value[def.key])) {
        labelAt(rotor, def, i, LABEL_SIZE, DIM);
      }
    }
    if (ROOMY) rotor.append(el("g", { class: "dial-labels" }));
    shell.append(rotor);
    attachPointer(shell, def);
    attachKeys(shell, def);
    groups.set(def.key, rotor);
    svg.append(shell);
    if (!rots.has(def.key)) {
      rots.set(def.key, -(value[def.key] - def.min) * step);
    }
    applyRotation(def, false);
    paintCurrent(def);
  }

  function screenAngle(e: PointerEvent): number {
    const r = (svg as unknown as SVGSVGElement).getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  function attachPointer(g: SVGGElement, def: RingDef): void {
    let dragging = false;
    let last = 0;
    let startX = 0;
    let startY = 0;
    g.addEventListener("pointerdown", (e) => {
      dragging = true;
      last = screenAngle(e);
      startX = e.clientX;
      startY = e.clientY;
      g.setPointerCapture(e.pointerId);
    });
    g.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const a = screenAngle(e);
      let d = a - last;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      last = a;
      const n = countOf(def);
      const step = 360 / n;
      rots.set(def.key, (rots.get(def.key) ?? 0) - d);
      const idx =
        (((Math.round(-(rots.get(def.key) ?? 0) / step) % n) + n) % n);
      value[def.key] = def.min + idx;
      hasValue = true;
      clampDay();
      applyRotation(def, false);
      if (paintedIdx.get(def.key) !== idx) paintCurrent(def);
      refreshReadout();
    });
    g.addEventListener("pointerup", (e) => {
      dragging = false;
      const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (moved < 6) {
        // Tap: spin the tapped value to the top marker.
        const n = countOf(def);
        const idx = indexFromTap(
          screenAngle(e),
          rots.get(def.key) ?? 0,
          n,
        );
        value[def.key] = def.min + idx;
      }
      if (def.key === "year" || def.key === "month") {
        clampDay();
        syncDayRing();
      }
      settle(def, true);
      commit();
    });
    g.addEventListener("pointercancel", () => {
      dragging = false;
      settle(def, true);
      commit();
    });
  }

  function attachKeys(g: SVGGElement, def: RingDef): void {
    g.addEventListener("keydown", (e) => {
      const jump = e.shiftKey ? 10 : 1;
      let d = 0;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") d = jump;
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") d = -jump;
      else return;
      e.preventDefault();
      const n = countOf(def);
      const idx =
        (((value[def.key] - def.min + d) % n) + n) % n;
      value[def.key] = def.min + idx;
      if (def.key === "year" || def.key === "month") {
        clampDay();
        syncDayRing();
      }
      settle(def, true);
      commit();
    });
  }

  // Center readout: click to type MM/DD/YYYY directly.
  const typeWrap = document.createElement("div");
  typeWrap.className = "dial-type hidden";
  typeWrap.innerHTML = `
    <input class="dial-input" inputmode="numeric" placeholder="MM/DD/YYYY HH:MM"
      aria-label="Type your date and time of birth as MM/DD/YYYY HH:MM" maxlength="16" />
    <p class="dial-type-error" role="alert"></p>
  `;
  const typeInput = typeWrap.querySelector<HTMLInputElement>(".dial-input")!;
  const typeError = typeWrap.querySelector(".dial-type-error")!;

  function closeTyper(): void {
    typeWrap.classList.add("hidden");
    typeError.textContent = "";
  }

  function openTyper(): void {
    typeInput.value = hasValue
      ? `${pad(value.month)}/${pad(value.day)}/${value.year} ` +
        `${pad(value.hour)}:${pad(value.minute)}`
      : "";
    typeError.textContent = "";
    typeWrap.classList.remove("hidden");
    typeInput.focus();
    typeInput.select();
  }

  readout.addEventListener("click", openTyper);
  readout.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openTyper();
    }
  });

  typeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      try {
        const parsed = parseDialMoment(typeInput.value, maxYear);
        value.year = parsed.year;
        value.month = parsed.month;
        value.day = parsed.day;
        value.hour = parsed.hour;
        value.minute = parsed.minute;
        syncDayRing();
        for (const def of defs()) {
          if (def.key !== "day") settle(def, true);
        }
        settle(defs().find((d) => d.key === "day")!, true);
        commit();
        closeTyper();
      } catch (err) {
        typeError.textContent =
          err instanceof Error ? err.message : String(err);
      }
    } else if (e.key === "Escape") {
      closeTyper();
    }
  });
  typeInput.addEventListener("blur", () => {
    // Enter commits explicitly; wandering off cancels quietly.
    if (!typeWrap.classList.contains("hidden") && typeError.textContent === "") {
      closeTyper();
    }
  });

  for (const def of defs()) buildRing(def);
  if (opts.orbit) {
    // Decorative orbit: same SVG coordinates as the rings, so it is
    // concentric and circular by construction — never eyeballed.
    svg.append(
      el("circle", {
        cx: String(C),
        cy: String(C),
        r: "196",
        fill: "none",
        stroke: "rgba(201, 162, 39, 0.35)",
        "stroke-width": "1",
        "stroke-dasharray": "5 4",
        "pointer-events": "none",
        class: "dial-orbit",
      }),
    );
  }
  svg.append(
    el("circle", {
      cx: String(C),
      cy: String(C),
      r: "54",
      fill: "#070b16",
      opacity: "0.88",
      "pointer-events": "none",
    }),
  );
  svg.append(readout);
  container.replaceChildren(svg);
  container.classList.add("dial-holder");
  container.append(typeWrap);
  refreshReadout();

  return {
    getValue: () => (hasValue ? { ...value } : null),
    setValue: (v: DialValue) => {
      hasValue = true;
      Object.assign(value, {
        ...v,
        year: Math.min(Math.max(v.year, MIN_YEAR), maxYear),
      });
      clampDay();
      syncDayRing();
      for (const def of defs()) settle(def, false);
      commit();
    },
  };
}

/**
 * Phone path (≤560px): the rotary rings render twisted and tiny on
 * real phones, so mobile gets a touch-native wheel picker instead:
 * five snap-scroll drums (month/day/year/hour/minute) in a brass
 * frame, with the two-line readout on top. Same DialValue in and
 * out — chart and ephemeris code can't tell the difference. Columns
 * only offer valid options, so out-of-range input is impossible and
 * validation is clamping, not parsing.
 */
function mountTouchDial(
  container: HTMLElement,
  initial: DialValue | null,
  onChange?: (v: DialValue) => void,
): { getValue: () => DialValue | null; setValue: (v: DialValue) => void } {
  const maxYear = dialMaxYear();
  let hasValue = initial !== null;
  const start = initial ?? EMPTY_HOME;
  const value: DialValue = {
    ...start,
    year: Math.min(Math.max(start.year, MIN_YEAR), maxYear),
  };
  if (value.day > daysIn(value.year, value.month)) {
    value.day = daysIn(value.year, value.month);
  }

  const CELL = 44;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  interface DrumDef {
    key: keyof DialValue;
    cap: string;
    label: string;
    count: () => number;
    format: (i: number) => string;
    toIndex: (v: number) => number;
    toValue: (i: number) => number;
  }
  const drums: DrumDef[] = [
    { key: "month", cap: "Month", label: "Month", count: () => 12, format: (i) => MONTHS[i], toIndex: (v) => v - 1, toValue: (i) => i + 1 },
    { key: "day", cap: "Day", label: "Day", count: () => daysIn(value.year, value.month), format: (i) => String(i + 1), toIndex: (v) => v - 1, toValue: (i) => i + 1 },
    { key: "year", cap: "Year", label: "Year", count: () => maxYear - MIN_YEAR + 1, format: (i) => String(MIN_YEAR + i), toIndex: (v) => v - MIN_YEAR, toValue: (i) => MIN_YEAR + i },
    { key: "hour", cap: "Hour", label: "Hour", count: () => 24, format: (i) => pad(i), toIndex: (v) => v, toValue: (i) => i },
    { key: "minute", cap: "Minute", label: "Minute", count: () => 60, format: (i) => pad(i), toIndex: (v) => v, toValue: (i) => i },
  ];

  const wrap = document.createElement("div");
  wrap.className = "dial-wheels";
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", "Birth date and time picker");
  wrap.innerHTML = `
    <div class="dial-wheels-readout" aria-live="polite"></div>
    <div class="dial-drums"></div>
    <p class="dial-wheels-error" role="alert"></p>
  `;
  const readout = wrap.querySelector<HTMLElement>(".dial-wheels-readout")!;
  const drumsEl = wrap.querySelector<HTMLElement>(".dial-drums")!;
  const errBox = wrap.querySelector(".dial-wheels-error")!;

  const views = new Map<keyof DialValue, HTMLElement>();
  const cells = new Map<keyof DialValue, HTMLElement[]>();

  function paint(): void {
    readout.replaceChildren();
    const d = document.createElement("div");
    d.textContent = hasValue
      ? `${pad(value.month)}/${pad(value.day)}/${value.year}`
      : "--/--/----";
    const t = document.createElement("div");
    t.className = "dim";
    t.textContent = hasValue ? `${pad(value.hour)}:${pad(value.minute)}` : "--:--";
    readout.append(d, t);
    for (const def of drums) {
      const idx = def.toIndex(value[def.key]);
      cells.get(def.key)!.forEach((c, i) => {
        const on = hasValue && i === idx;
        c.classList.toggle("sel", on);
        c.setAttribute("aria-selected", on ? "true" : "false");
      });
    }
  }

  function commit(): void {
    hasValue = true;
    errBox.textContent = "";
    paint();
    onChange?.({ ...value });
  }

  function fillDrum(def: DrumDef): void {
    const view = views.get(def.key)!;
    view.replaceChildren();
    const list: HTMLElement[] = [];
    const top = document.createElement("div");
    top.className = "dial-spacer";
    top.setAttribute("aria-hidden", "true");
    view.append(top);
    for (let i = 0; i < def.count(); i++) {
      const c = document.createElement("div");
      c.className = "dial-cell";
      c.setAttribute("role", "option");
      c.dataset.i = String(i);
      c.textContent = def.format(i);
      view.append(c);
      list.push(c);
    }
    const bottom = document.createElement("div");
    bottom.className = "dial-spacer";
    bottom.setAttribute("aria-hidden", "true");
    view.append(bottom);
    cells.set(def.key, list);
  }

  function syncDayDrum(): void {
    const max = daysIn(value.year, value.month);
    if (value.day > max) value.day = max;
    const dayDef = drums.find((d) => d.key === "day")!;
    fillDrum(dayDef);
    views.get("day")!.scrollTop = (value.day - 1) * CELL;
  }

  /** Read the settled scroll position back into the value. */
  function settleDrum(def: DrumDef): void {
    const view = views.get(def.key)!;
    const i = Math.min(
      Math.max(Math.round(view.scrollTop / CELL), 0),
      def.count() - 1,
    );
    const v = def.toValue(i);
    if (value[def.key] === v) {
      // Snapped back where it started: repaint the highlight only.
      paint();
      return;
    }
    value[def.key] = v;
    if (def.key === "month" || def.key === "year") syncDayDrum();
    commit();
  }

  function setIndex(def: DrumDef, i: number): void {
    const clamped = Math.min(Math.max(i, 0), def.count() - 1);
    views.get(def.key)!.scrollTop = clamped * CELL;
    settleDrum(def);
  }

  function buildDrum(def: DrumDef): void {
    const col = document.createElement("div");
    col.className = "dial-drum";
    const cap = document.createElement("div");
    cap.className = "dial-drum-cap";
    cap.textContent = def.cap;
    const view = document.createElement("div");
    view.className = "dial-drum-view";
    view.tabIndex = 0;
    view.setAttribute("role", "listbox");
    view.setAttribute("aria-label", def.label);
    col.append(cap, view);
    drumsEl.append(col);
    views.set(def.key, view);
    fillDrum(def);
    // Tap a cell to spin it to center; the settle commits it.
    view.addEventListener("click", (e) => {
      const cell = (e.target as HTMLElement).closest(".dial-cell");
      if (!cell) return;
      const i = Number((cell as HTMLElement).dataset.i);
      view.scrollTo({ top: i * CELL, behavior: reducedMotion ? "auto" : "smooth" });
    });
    // A scroll that rests commits; glides only repaint on settle.
    let timer = 0;
    view.addEventListener("scroll", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => settleDrum(def), 110);
    });
    view.addEventListener("keydown", (e) => {
      if (e.key === "Home") {
        e.preventDefault();
        setIndex(def, 0);
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        setIndex(def, def.count() - 1);
        return;
      }
      const jump = e.shiftKey ? 10 : 1;
      let d = 0;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") d = jump;
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") d = -jump;
      else return;
      e.preventDefault();
      setIndex(def, def.toIndex(value[def.key]) + d);
    });
  }

  for (const def of drums) buildDrum(def);
  // Attach first: scroll positions only stick — and settle reads
  // them back correctly — once the drums are in the document.
  container.replaceChildren(wrap);
  for (const def of drums) {
    views.get(def.key)!.scrollTop = def.toIndex(value[def.key]) * CELL;
  }
  paint();

  return {
    getValue: () => (hasValue ? { ...value } : null),
    setValue: (v: DialValue) => {
      hasValue = true;
      Object.assign(value, {
        ...v,
        year: Math.min(Math.max(v.year, MIN_YEAR), maxYear),
      });
      if (value.day > daysIn(value.year, value.month)) {
        value.day = daysIn(value.year, value.month);
      }
      syncDayDrum();
      for (const def of drums) {
        if (def.key !== "day") {
          views.get(def.key)!.scrollTop = def.toIndex(value[def.key]) * CELL;
        }
      }
      commit();
    },
  };
}
