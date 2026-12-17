import { spawnSync } from "node:child_process";

const COLOR_EMOJI = /AppleColorEmoji|NotoColorEmoji/;

/**
 * Fails on non-brand faces and Type 3 faces, except for Chrome's system emoji bitmaps:
 * AppleColorEmoji on macOS and NotoColorEmoji on Linux. A renderer substitutes a system font
 * silently, and the PDF still looks deliberate; a variable font embeds as Type 3 glyphs, which
 * some readers and print shops rasterize.
 */
export function assertBrandFonts(pdfPath: string): void {
  const result = spawnSync("pdffonts", [pdfPath], { encoding: "utf8" });
  if (result.error)
    throw new Error(
      `pdffonts (poppler) is required to check ${pdfPath}; without it no font is checked`,
    );
  if (result.status !== 0)
    throw new Error(`pdffonts could not read ${pdfPath}: ${result.stderr.trim()}`);
  const fonts = result.stdout.split("\n").slice(2).filter(Boolean);
  if (fonts.length === 0) throw new Error(`${pdfPath} embeds no font`);
  const foreign = fonts.filter((line) => !/Inter|JetBrains/.test(line) && !COLOR_EMOJI.test(line));
  if (foreign.length > 0) {
    throw new Error(`${pdfPath} fell back to a non-brand face:\n${foreign.join("\n")}`);
  }
  const type3 = fonts.filter((line) => / Type 3 /.test(line) && !COLOR_EMOJI.test(line));
  if (type3.length > 0) {
    throw new Error(`${pdfPath} embeds Type 3 faces, from a variable font:\n${type3.join("\n")}`);
  }
}
