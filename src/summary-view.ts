/**
 * Step 3 summary screen: the privacy proof. Left shows what was
 * scrubbed (stays local); right is the exact cloud payload, editable,
 * approved explicitly. Nothing is sent anywhere in step 3.
 */
import { isFirebaseConfigured } from "./firebase";
import { friendlyCloudError } from "./cloud";
import { askNano, askNanoStrict, isDeviceUnavailable } from "./nano-chat";
import {
  getBirthData,
  getDiaryEntries,
  getPrefs,
  getSummary,
  getTurns,
  saveSummary,
} from "./store";
import {
  buildSummaryInput,
  countWords,
  findLeaks,
  reflectionPrompt,
} from "./summary";

export function mountSummaryView(
  root: HTMLElement,
  opts: { onBack?: () => void; onEnter?: () => void; onApproved?: () => void } = {},
): void {
  root.innerHTML = `
  ${opts.onBack ? `<div class="row split"><button type="button" class="ghost" id="btn-back">← Back to interview</button>${opts.onEnter ? `<button type="button" class="gold" id="btn-enter-booth">Enter the booth →</button>` : ""}</div>` : ""}
  <header class="masthead slim">
    <p class="eyebrow">Your review · nothing sent yet</p>
    <h1>Your Summary</h1>
    <p class="lede">The left panel stays on this device. The right panel is
    exactly what the cloud will see — after you approve it.</p>
  </header>

  <div id="summary-empty"></div>

  <section class="panel hidden" id="summary-main" aria-label="Summary review">
    <div class="diff">
      <div class="diff-side shielded">
        <h2><svg class="lock" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="5" y="11" width="14" height="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2"/></svg> Stays local</h2>
        <ul id="scrubbed-list"></ul>
      </div>
      <div class="diff-side payload">
        <h2>Cloud payload <span id="payload-badge"></span></h2>
        <textarea id="summary-text" rows="8" aria-label="Profile summary"></textarea>
        <p class="payload-meta"><span id="word-count"></span></p>
        <p class="scrub-note" id="scrub-note"></p>
        <div class="row">
          <button type="button" class="gold" id="btn-generate">Regenerate</button>
          <button type="button" class="ghost" id="btn-approve">Approve</button>
        </div>
        <p class="form-error" id="summary-error" role="alert"></p>
        <p class="hint" id="approved-note"></p>
      </div>
    </div>
  </section>

  <section class="panel hidden" id="reflection-card" aria-labelledby="h-refl">
    <h2 id="h-refl">Offline reflection</h2>
    <p>Strict mode is on: this 2-sentence reflection is written entirely
    on-device. <span class="badge badge--on-device sm">ON_DEVICE</span></p>
    <div class="row">
      <button type="button" class="gold" id="btn-reflect">Write today's reflection</button>
    </div>
    <pre class="output" id="reflection-output"></pre>
  </section>
  `;

  if (opts.onBack) {
    root.querySelector("#btn-back")!.addEventListener("click", () => opts.onBack!());
  }
  if (opts.onEnter) {
    root.querySelector("#btn-enter-booth")!.addEventListener("click", () => opts.onEnter!());
  }

  const empty = root.querySelector("#summary-empty")!;
  const main = root.querySelector("#summary-main")!;
  const scrubbedList = root.querySelector("#scrubbed-list")!;
  const text = root.querySelector<HTMLTextAreaElement>("#summary-text")!;
  const wordCount = root.querySelector("#word-count")!;
  const scrubNote = root.querySelector("#scrub-note")!;
  const payloadBadge = root.querySelector("#payload-badge")!;
  const btnGenerate = root.querySelector<HTMLButtonElement>("#btn-generate")!;
  const btnApprove = root.querySelector<HTMLButtonElement>("#btn-approve")!;
  const errBox = root.querySelector("#summary-error")!;
  const approvedNote = root.querySelector("#approved-note")!;
  const reflectionCard = root.querySelector("#reflection-card")!;
  const btnReflect = root.querySelector<HTMLButtonElement>("#btn-reflect")!;
  const reflectionOut = root.querySelector("#reflection-output")!;

  let birth: Awaited<ReturnType<typeof getBirthData>> = null;
  let localOnly = false;
  let busy = false;

  function refreshMeta(): void {
    wordCount.textContent = `${countWords(text.value)} words (target: under 120)`;
    const leaks = findLeaks(text.value, birth);
    if (leaks.length === 0) {
      scrubNote.className = "scrub-note clean";
      scrubNote.textContent =
        "Zero identifying timestamps, locations, or raw diary inputs included in cloud payload.";
    } else {
      scrubNote.className = "scrub-note warn";
      scrubNote.textContent =
        `Possible identifiers in the payload: ${leaks.join(", ")}. ` +
        "Edit the text or regenerate before approving.";
    }
  }

  text.addEventListener("input", refreshMeta);

  async function generate(): Promise<void> {
    if (busy) return;
    busy = true;
    errBox.textContent = "";
    // Loading state lives inside the payload box; the previous text is
    // restored if generation fails.
    const prev = text.value;
    text.value = "Generating your cloud payload…";
    text.disabled = true;
    text.setAttribute("aria-busy", "true");
    btnGenerate.disabled = true;
    try {
      const turns = await getTurns();
      const answers = turns
        .filter((t) => t.role === "answer" && (t.step ?? "open") === "open")
        .map((t) => t.text);
      const diary = (await getDiaryEntries(30))
        .filter((d) => d.text.trim() !== "")
        .slice(0, 5);
      const input = buildSummaryInput(answers, diary);
      const reply = localOnly
        ? await askNanoStrict(input)
        : await askNano(input, false);
      text.value = reply.text;
      payloadBadge.innerHTML =
        reply.inferenceSource === "on_device"
          ? `<span class="badge badge--on-device sm">ON_DEVICE</span>`
          : `<span class="badge badge--in-cloud-fallback sm">IN_CLOUD (FALLBACK)</span>`;
      await saveSummary({
        text: reply.text,
        status: "draft",
        diaryEntriesIncluded: diary.length,
        updatedAt: Date.now(),
      });
      approvedNote.textContent = "";
      refreshMeta();
    } catch (err) {
      text.value = prev;
      errBox.textContent = isDeviceUnavailable(err)
        ? "On-device model unavailable — turn off strict mode for cloud fallback, or retry on a Nano device."
        : `Generation failed: ${friendlyCloudError(err)}`;
    } finally {
      busy = false;
      btnGenerate.disabled = false;
      text.disabled = false;
      text.removeAttribute("aria-busy");
    }
  }

  btnGenerate.addEventListener("click", () => void generate());

  btnApprove.addEventListener("click", () => {
    if (busy || text.value.trim() === "") return;
    busy = true;
    void (async () => {
      try {
        const diary = (await getDiaryEntries(30)).filter(
          (d) => d.text.trim() !== "",
        ).length;
        await saveSummary({
          text: text.value.trim(),
          status: "approved",
          diaryEntriesIncluded: Math.min(diary, 5),
          updatedAt: Date.now(),
        });
        approvedNote.textContent =
          "Approved. Your Today, Tarot, and Chart readings will be written from this text. Nothing leaves the device until a reading is written, and then only this approved text goes.";
        updateReflectionCard();
        opts.onApproved?.();
      } finally {
        busy = false;
      }
    })();
  });

  function updateReflectionCard(): void {
    void getSummary().then((s) => {
      const show = localOnly && s?.status === "approved";
      reflectionCard.classList.toggle("hidden", !show);
    });
  }

  btnReflect.addEventListener("click", () => {
    if (busy) return;
    busy = true;
    btnReflect.disabled = true;
    reflectionOut.textContent = "Writing on-device…";
    void (async () => {
      try {
        const s = await getSummary();
        if (!s) return;
        const reply = await askNanoStrict(reflectionPrompt(s.text));
        reflectionOut.textContent = reply.text;
      } catch (err) {
        reflectionOut.textContent = isDeviceUnavailable(err)
          ? "On-device model unavailable on this device."
          : `Reflection failed: ${String(err)}`;
      } finally {
        busy = false;
        btnReflect.disabled = false;
      }
    })();
  });

  void (async () => {
    const [turns, prefs, saved, diaryCount] = await Promise.all([
      getTurns(),
      getPrefs(),
      getSummary(),
      getDiaryEntries(30).then((d) => d.filter((e) => e.text.trim() !== "").length),
    ]);
    localOnly = prefs.localOnly;
    birth = await getBirthData();
    const openAnswers = turns.filter(
      (t) => t.role === "answer" && (t.step ?? "open") === "open",
    );
    if (openAnswers.length === 0) {
      empty.innerHTML = `<section class="panel"><p>Complete the <a href="#/interview">interview</a> first — there are no answers to summarize yet.</p></section>`;
      return;
    }
    main.classList.remove("hidden");
    const items: string[] = [];
    if (birth) {
      items.push(`Birth date ${birth.dateISO}`);
      items.push(`Birth time ${birth.timeHHMM}`);
      items.push(`Birthplace ${birth.placeLabel}`);
    }
    items.push(
      `${openAnswers.length} raw interview answer${openAnswers.length === 1 ? "" : "s"}`,
    );
    items.push(
      diaryCount > 0
        ? `${diaryCount} diary ${diaryCount === 1 ? "entry" : "entries"} (themes only in payload)`
        : "Diary entries (none yet — add some on the Diary screen)",
    );
    scrubbedList.innerHTML = items.map(() => `<li></li>`).join("");
    scrubbedList.querySelectorAll("li").forEach((li, idx) => {
      li.textContent = items[idx];
    });
    if (saved) {
      text.value = saved.text;
      if (saved.status === "approved") {
        approvedNote.textContent =
          "Approved. Your Today, Tarot, and Chart readings will be written from this text. Nothing leaves the device until a reading is written, and then only this approved text goes.";
      }
    }
    if (!isFirebaseConfigured()) {
      errBox.textContent = "Link Firebase to enable generation (see Settings).";
      btnGenerate.disabled = true;
    }
    refreshMeta();
    updateReflectionCard();
    // No saved payload yet: generate on open so review needs no click.
    // A saved draft/approval is left alone — never clobbered, never
    // regenerated behind the user's back.
    if (!saved && isFirebaseConfigured()) void generate();
  })();
}
