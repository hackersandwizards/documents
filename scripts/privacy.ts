#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { denyPatterns } from "./deny-patterns";
import { brandCompany, ROOT } from "./root";
import * as agreements from "./sample-agreements";
import * as proposals from "./sample-proposals";
import * as survey from "./sample-survey";
import * as timesheets from "./sample-timesheets";
import * as samples from "./samples";

const sampleModules = {
  "scripts/samples.ts": samples,
  "scripts/sample-agreements.ts": agreements,
  "scripts/sample-proposals.ts": proposals,
  "scripts/sample-survey.ts": survey,
  "scripts/sample-timesheets.ts": timesheets,
};
const sampleData = {};
for (const data of Object.values(sampleModules)) Object.assign(sampleData, data);

const MAIL_DOMAINS = /^(hackersandwizards\.dev|example\.(com|org|net|de))$/i;
const company = brandCompany();
const STREETS = new Set([company.street, "Beispielweg 12", "Example Road 12"]);
// Every word a person or client in the samples' props may carry: invented, our own company, or a
// salutation's opener.
const INVENTED = new Set([
  ..."Mara Beispiel Jonas Probst Erika Max Mustermann Musterwerk AG Ltd Partner Hallo Dear".split(
    " ",
  ),
  ...company.name.split(" "),
  ...company.legal.split(" "),
]);
const PERSON_KEYS =
  /^(personName|recipientName|recipientFirstName|attendeeName|attendeeCompany|employee|contact|company|client|clientShort|shortName|customerName|counterparty|party|salutation)$/;
// A key holding a name only at a place: a signer's name, an address's first line, a letter's
// greeting, a certificate title's attendee after its colon.
const personAt = (path: string, key: string) =>
  (key === "name" && /\b(signers|signatures)\[/.test(path)) ||
  /\.(client|recipient)\.lines\[0\]$/.test(path) ||
  /\.letter\.greeting\[0\]$/.test(path) ||
  /^certificate\w*\.title$/.test(path);

const RULES: { what: string; pattern: RegExp; allowed?: (match: string) => boolean }[] = [
  {
    what: "A numeric euro figure can expose private prices. Replace it in the source with a placeholder such as X.XXX €.",
    pattern:
      /\d[\d.,]*(?:,[-–])?(?:\s|&nbsp;|&#160;)?(?:[kT]|Mio\.|Mrd\.)?(?:\s|&nbsp;|&#160;)?(?:€|&euro;|&#8364;|&#x20ac;|EUR\b|Euros?\b)|(?:€|&euro;|&#8364;|&#x20ac;|\bEUR|\bEuro)(?:\s|&nbsp;|&#160;)?\d/gi,
  },
  {
    what: "A mail address outside the allowed domains can expose contact details. Replace it in the source with an address on example.com.",
    // Not before a colon and a path, quote or backtick: git@host:org/repo is an SSH remote.
    pattern:
      /[\p{L}\p{N}_.+-]+@((?:[\p{L}\p{N}_-]+\.)+\p{L}{2,})(?![\p{L}\p{N}_.-]*:[\p{L}\p{N}_"'`/~])/giu,
    allowed: (m) => MAIL_DOMAINS.test(m.split("@")[1]),
  },
  {
    what: "A phone number can expose contact details. Remove it from the source or replace it with a nonnumeric placeholder.",
    pattern:
      /(?<![\w+])\+\d{1,3}(?:[\s.-]\d{1,4}){3,}(?![\w.,])|(?<!\w)\+\d{2}[\s/-]?(?:\(0\)\s?)?\(?0?\d{2,5}\)?[\s/-]?\d{3,}|(?<![\w.,])\(?0\d{2,4}\)?(?: ?[/-] ?|\s)?\d{5,}|(?<![\w.,])0\d{2,4}(?: ?[/-] ?|\s)[1-9]\d{1,3}(?:\s\d{2,4})+/g,
  },
  // The lowercase German alternative requires digits after the country code to reduce false matches in hexadecimal hashes.
  {
    what: "An IBAN can expose bank details. Remove it from the source or replace it with a nonnumeric placeholder.",
    pattern: /\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){3,}|\bde\d{2}(?: ?\d{4}){4} ?\d{2}\b/g,
  },
  {
    what: "A credential ID without the EXAMPLE0EXAMPLE0 suffix can expose an issued credential. Replace the ID suffix in the source with EXAMPLE0EXAMPLE0.",
    pattern: /\bHW(?:-[A-Z]{2,})+-\d{6}-[A-Z\d]{8,}\b/g,
    allowed: (m) => m.endsWith("-EXAMPLE0EXAMPLE0"),
  },
  {
    what: "A street address outside the allowed set can expose a private address. Replace it in the source with an invented address from STREETS in scripts/privacy.ts.",
    pattern:
      // A lookbehind, since \b knows no umlaut even under /u.
      /(?<![\p{L}\p{N}])\p{Lu}[\p{L}-]*(?:straße|strasse|str\.|weg|gasse|allee|platz|damm|ring|chaussee|stieg|kamp|deich|ufer|kai)\s+\d+|(?<![\p{L}\p{N}])\p{Lu}\p{L}+ (?:Straße|Strasse|Weg|Gasse|Allee|Platz|Damm|Ring|Wall|Road|Street|Avenue|Lane) \d+/gu,
    allowed: (m) => STREETS.has(m),
  },
];

export interface Finding {
  file: string;
  line: number;
  what: string;
}

function files(root: string, entry: string): string[] {
  // Installed dependencies and Astro's cache are not the package's own files.
  if (/(^|\/)(node_modules|\.astro)$/.test(entry)) return [];
  const path = join(root, entry);
  const stat = statSync(path, { throwIfNoEntry: false });
  if (stat === undefined) return [];
  if (stat.isFile()) return [path];
  return readdirSync(path).flatMap((child) => files(root, join(entry, child)));
}

/** Every file that is or may become public: in a checkout, each file git tracks or would add and
 *  the built type pages; in an installed package, which has no .git, every file it ships. */
function scanned(root: string): string[] {
  if (!existsSync(join(root, ".git"))) return files(root, ".");
  const git = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  });
  if (git.status !== 0)
    throw new Error(
      `git ls-files failed in ${root}: ${git.stderr?.trimEnd() || git.error?.message}\nThe privacy check cannot list files to scan. Run git status in that checkout and repair the reported Git error before retrying.`,
    );
  const listed = git.stdout
    .split("\0")
    .filter(Boolean)
    .map((f) => join(root, f))
    // A deleted file or a link to a directory (.agents/skills) is no text to read.
    .filter((f) => existsSync(f) && statSync(f).isFile());
  return [...listed, ...files(root, "dist/types")];
}

// Data URIs (faces, logos, the QR code) are base64, where any pattern matches by chance.
const withoutDataUris = (text: string) =>
  text.replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g, "data:");

// Astro's scope hashes can start with EUR and a digit. Skip the generated attribute names in
// opening tags and style selectors, keeping quoted values and page text available to the scan.
const withoutAstroScopes = (html: string) =>
  html.replace(
    /(<style\b[^>]*>[\s\S]*?<\/style\s*>)|<[a-z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,
    (markup, style) =>
      style
        ? markup.replace(/"[^"]*"|'[^']*'|\[data-astro-cid-[a-z2-7]{8}\]/g, (token) =>
            token.startsWith("[") ? "[data-astro-cid]" : token,
          )
        : markup.replace(/"[^"]*"|'[^']*'|\sdata-astro-cid-[a-z2-7]{8}(?=[\s/>])/g, (token) =>
            token.startsWith('"') || token.startsWith("'") ? token : token[0] + "data-astro-cid",
          ),
  );

/** The text rules, and each deny term, over every scanned file under `root`: a term in a file's
 *  path at line 0, in its text at the line the term starts on. */
export function scanText(root: string, deny: string[] = []): Finding[] {
  const terms = deny.map((term) => ({ term, ...denyPatterns(term) }));
  const findings: Finding[] = [];
  for (const file of scanned(root)) {
    const path = relative(root, file);
    for (const { term, inPath } of terms)
      if (path.match(inPath))
        findings.push({
          file: path,
          line: 0,
          what: `The term "${term}" in the path is on the deny list. Rename the flagged file or directory in the source and regenerate it if it was built.`,
        });
    const bytes = readFileSync(file);
    // Treat a NUL byte as a sign of binary content to avoid matching private-data patterns against binary files.
    if (bytes.includes(0)) continue;
    const text = withoutDataUris(bytes.toString("utf8"));
    const ruleText = path.endsWith(".html") ? withoutAstroScopes(text) : text;
    ruleText.split("\n").forEach((line, i) => {
      for (const rule of RULES)
        for (const [match] of line.matchAll(rule.pattern))
          if (!rule.allowed?.(match)) findings.push({ file: path, line: i + 1, what: rule.what });
    });
    for (const { term, inText } of terms) {
      const at = new Set(
        inText.flatMap((pattern) => [...text.matchAll(pattern)].map((m) => m.index)),
      );
      for (const index of [...at].sort((a, b) => a - b))
        findings.push({
          file: path,
          line: text.slice(0, index).split("\n").length,
          what: `The term "${term}" is on the deny list. Remove or replace it in the flagged source and regenerate the page if it was built.`,
        });
    }
  }
  return findings;
}

/** Each person or client the samples' props name, word by word against the invented names. */
export function scanSamples(data: object = sampleData): string[] {
  const found: string[] = [];
  const walk = (value: unknown, path: string, key: string) => {
    if (typeof value === "string") {
      if (!PERSON_KEYS.test(key) && !personAt(path, key)) return;
      const named = key === "title" ? value.slice(value.lastIndexOf(": ") + 1) : value;
      const words = named.replace(/[(),]/g, " ").split(/\s+/).filter(Boolean);
      const foreign = words.filter((w) => /\p{L}/u.test(w) && !INVENTED.has(w));
      if (foreign.length > 0) found.push(`${path}: ${foreign.join(" ")}`);
    } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`, key));
    else if (value && typeof value === "object")
      for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, k);
  };
  for (const [name, value] of Object.entries(data)) walk(value, name, name);
  return found;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const denyAt = args.indexOf("--deny");
  if (args.includes("--help") || (args.length > 0 && (denyAt !== 0 || args.length !== 2))) {
    console.log("Usage: bun run documents-privacy [--deny <terms.txt>]");
    process.exit(args.includes("--help") ? 0 : 1);
  }
  const deny =
    denyAt === 0
      ? readFileSync(args[1], "utf8")
          .split("\n")
          .map((t) => t.trim())
          .filter(Boolean)
      : [];
  if (denyAt === 0 && deny.length === 0) {
    console.error(
      `documents-privacy: ${args[1]} holds no deny terms, so the check cannot look for private names in paths or text. Put one term per line in ${args[1]} and rerun with --deny.`,
    );
    process.exit(1);
  }
  const findings = scanText(ROOT, deny);
  const names = Object.entries(sampleModules).flatMap(([file, data]) =>
    scanSamples(data).map(
      (finding) =>
        `${file} ${finding}: Public samples must use invented names. Replace the flagged words in this field with invented words from INVENTED in scripts/privacy.ts.`,
    ),
  );
  for (const f of findings) console.error(`${f.file}:${f.line}: ${f.what}`);
  for (const n of names) console.error(n);
  if (findings.length + names.length > 0) {
    console.error("documents-privacy: the package carries what may not be public.");
    process.exit(1);
  }
  console.log(`documents-privacy: clean${deny.length ? `, ${deny.length} deny terms` : ""}`);
}
