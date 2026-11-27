import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const VIEW = readFileSync(
  fileURLToPath(new URL("./summary-view.ts", import.meta.url)),
  "utf8",
);

// The approval click sends nothing: the button must not promise a
// send, and the confirmation stays short — no workflow explanation,
// no view names, no em dash.
describe("summary approval copy", () => {
  it("labels the approve button without a send promise", () => {
    expect(VIEW).toContain('id="btn-approve">Approve</button>');
    expect(VIEW).not.toContain("Approve &");
  });

  it("confirms briefly at both sites, with no em dash", () => {
    const confirmation = "Approved. Your readings will be based on this summary.";
    const hits = VIEW.split(confirmation).length - 1;
    expect(hits).toBe(2);
    expect(confirmation).not.toContain("—");
    expect(VIEW).not.toContain("nothing has left the device yet");
    expect(VIEW).not.toContain("Nothing leaves the device until a reading is written");
  });
});
