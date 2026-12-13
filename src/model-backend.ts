/**
 * Model backend for the Brass Booth port (redwhiteblue.net/booth).
 *
 * All remote model traffic goes to the booth's own PHP shim
 * (booth-proxy.php, same origin), which forwards server-side to the
 * home Jetson through the guarded tunnel, adding the shared key
 * header there. Browsers never see the tunnel URL or the key.
 *
 * When the model is asleep (tunnel down, Jetson off, unconfigured)
 * the shim answers 502 and this module raises ModelUnavailableError,
 * so callers surface the Booth's honest fallback — never a fake
 * reading and never a raw network error.
 */

export class ModelUnavailableError extends Error {
  constructor(message = "The Booth's model is asleep right now.") {
    super(message);
    this.name = "ModelUnavailableError";
  }
}

/**
 * True when the model backend endpoint exists in this build. The
 * port always ships the shim alongside the app, so the backend is
 * "configured" by construction; real availability is discovered at
 * call time (a 502 from the shim means the model is asleep).
 */
export function isModelBackendConfigured(): boolean {
  return true;
}

export interface JetsonReply {
  text: string;
  /** The model id the server reports for the reply. */
  model: string;
  /**
   * Why generation stopped, as the server reports it ("stop" when
   * the reply completed, "length" when the token budget cut it
   * off). Null when the server reports nothing. The model reasons
   * before it writes and the reasoning shares the token budget, so
   * a "length" reply can be a reading with its ending missing —
   * callers that need a complete text check this.
   */
  finishReason: string | null;
}

const PROXY_URL = `${import.meta.env.BASE_URL}booth-proxy.php`;

/** Client-side cap so a hung connection can't spin forever. */
const JETSON_TIMEOUT_MS = 180_000;

/**
 * One single-turn prompt to the Booth's model through the site shim.
 * Throws ModelUnavailableError on any failure — offline, 502 from
 * the shim, a malformed reply, or an empty one.
 */
export async function jetsonChat(
  prompt: string,
  opts?: { maxTokens?: number },
): Promise<JetsonReply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), JETSON_TIMEOUT_MS);
  let resp: Response;
  try {
    resp = await fetch(PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: prompt }],
        max_tokens: opts?.maxTokens ?? 1024,
        temperature: 0.7,
      }),
      signal: controller.signal,
    });
  } catch {
    throw new ModelUnavailableError();
  } finally {
    clearTimeout(timer);
  }
  if (!resp.ok) throw new ModelUnavailableError();
  let data: unknown;
  try {
    data = await resp.json();
  } catch {
    throw new ModelUnavailableError();
  }
  const record = data as {
    choices?: {
      message?: { content?: unknown };
      finish_reason?: unknown;
    }[];
    model?: unknown;
  } | null;
  const content = record?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new ModelUnavailableError();
  }
  const finish = record?.choices?.[0]?.finish_reason;
  return {
    text: content.trim(),
    model: typeof record?.model === "string" ? record.model : "jetson",
    finishReason: typeof finish === "string" ? finish : null,
  };
}
