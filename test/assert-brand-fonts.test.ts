import { spawnSync } from "node:child_process";
import { expect, test, vi } from "vitest";
import { assertBrandFonts } from "../scripts/assert-brand-fonts";

vi.mock("node:child_process", { spy: true });

function stubPdfFonts(row: string): void {
  const stdout = [
    "name                                 type              encoding         emb sub uni object ID",
    "------------------------------------ ----------------- ---------------- --- --- --- ---------",
    row,
    "",
  ].join("\n");
  vi.mocked(spawnSync).mockReturnValueOnce({
    pid: 1,
    status: 0,
    signal: null,
    output: [null, stdout, ""],
    stdout,
    stderr: "",
  });
}

test.each(["AppleColorEmoji", "NotoColorEmoji"])("accepts %s as Type 3", (face) => {
  stubPdfFonts(`DAAAAA+${face}  Type 3  Custom  yes yes yes  4  0`);
  expect(() => assertBrandFonts("document.pdf")).not.toThrow();
});

test("rejects a foreign face", () => {
  stubPdfFonts("DAAAAA+DejaVuSans  CID TrueType  Identity-H  yes yes yes  4  0");
  expect(() => assertBrandFonts("document.pdf")).toThrow(/non-brand face:[\s\S]*DejaVuSans/);
});

test("rejects a non-emoji Type 3 brand face", () => {
  stubPdfFonts("DAAAAA+Inter  Type 3  Custom  yes yes yes  4  0");
  expect(() => assertBrandFonts("document.pdf")).toThrow(/embeds Type 3 faces[\s\S]*Inter/);
});
