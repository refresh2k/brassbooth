import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const VIEW = readFileSync(
  fileURLToPath(new URL("./summary-view.ts", import.meta.url)),
  "utf8",
);

// The approval click sends nothing: the button must not promise a
// send, and the confirmation must state the real sequence — nothing
// leaves at approval time, and later only the approved text goes.
describe("summary approval copy", () => {
  it("labels the approve button without a send promise", () => {
    expect(VIEW).toContain('id="btn-approve">Approve</button>');
    expect(VIEW).not.toContain("Approve &");
  });

  it("confirms the real sequence at both sites, with no em dash", () => {
    const confirmation =
      "Approved. Your Today, Tarot, and Chart readings will be " +
      "written from this text. Nothing leaves the device until a " +
      "reading is written, and then only this approved text goes.";
    const hits = VIEW.split(confirmation).length - 1;
    expect(hits).toBe(2);
    expect(confirmation).not.toContain("—");
    expect(VIEW).not.toContain("nothing has left the device yet");
  });
});
