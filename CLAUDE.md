# CLAUDE.md

The hackers&wizards document engine as one package, `@hackersandwizards/documents`: the document
base `document.css`, the document components `components/Doc*.astro`, composing a component with
its props to standalone HTML (`scripts/compose-cli.ts`, the `documents-compose` command) and rendering
HTML to PDF with headless Chrome (`scripts/render-pdf.ts`). Company OS and the trainer hub run it
and keep what fills a document: the props, the Markdown reading, the callers.

This repo is public on GitHub (`github.com/hackersandwizards/documents`), its history included.
Consumers install it as a Git dependency pinned to a tag,
`git+https://github.com/hackersandwizards/documents.git#v<version>`, which needs no GitHub access.
`"private": true` stays: nothing is ever published to a registry. A release is a lightweight tag `v<version>` (`git tag`, never `-a`)
matching `package.json`. Nothing here writes into another repo.

**Anyone can read this whole repo, its history included.** Nothing goes in that may not be public:
no client document, price, rate, discount, client term, personal data or secret. Every rate or term
is a prop, and so is every word a component prints itself (`labels`, the survey readout's `text`,
today's words the default); the samples are fictitious and every euro figure in them is a placeholder.
`scripts/privacy.ts` (the `documents-privacy` command) holds that line without private data: euro
figures only as placeholders, mail only on example domains or ours, no phone, IBAN or street but
the imprint's and the invented ones, credential IDs only as `…-EXAMPLE0EXAMPLE0`, and every person
or client in the samples' name props (`PERSON_KEYS`, `personAt`) from its `INVENTED` words; a name
in free text, such as a title or an `html` body, is left to the deny terms. Company OS runs it with
its real names as `--deny` terms in its own gate, each matched in file paths and text, in any case,
across a line break and with `&` as an entity (an all-capitals term in lower case only in a slug), so
a real name the rules cannot see fails there; those names never enter this repo, and an empty deny
list fails. A comment in a
shipped file says what the code does and why, never its history: scores, review rounds, dates,
decision or item ids, pointers to review notes and names go to the commit message or
`docs/agent-work/`.

## Layout

The catalog can import components and scripts, and components can import scripts. Oxlint rejects
imports from `components/` or `catalog/` in `scripts/**`, including imports through the
package's own component exports. A component imports only this repo's files and the brand
package's exported files (`@hackersandwizards/brand/logos/...`), never an app path.

A consumer reaches the engine through `exports` in `package.json` and the `documents-compose`,
`documents-privacy` and `documents-styles` commands, run as `bun run <command>`. Every other path
is internal. `docs/layout.md` says what each file and folder holds, the exports and the peer
dependencies: read it before adding or moving a module.

## Commands

- `bun run check`: `scaffolding check`, the gate from `@hackersandwizards/scaffolding`: format,
  lint, stylelint (`stylelint.config.js`), typecheck (`tsc`, then `astro check` over the components,
  the catalog and the scripts, `scaffolding.typecheck`), structure, coupling, spaces,
  the confidential-terms check, licenses, `colours` (`brand-colours.json` holds the exceptions),
  `copies`, the fast tests, the catalog build and `admin-check`, then the steps from
  `scaffolding.check` in `package.json`: `browser-test`, `check:privacy`, `retired` over `dist/`,
  then `elements`. The browser, bundle and built catalog tests read `dist/` after the build.
  `.githooks/pre-commit` runs `bun run check:staged` (scaffolding's `check-staged`), and
  `.githooks/pre-push` runs `bun run check --changed` over each pushed range. Changed paths
  select fast steps, with all fast steps as the fallback. `colours` and `copies` run in every
  changed check, including an empty range. The catalog build, `browser-test`,
  `retired`, `elements` and the steps in `scaffolding.fullOnly` run only in the full gate.
  `bun install` points `core.hooksPath` at `.githooks/`.
- `bun run check:markers`, by hand after a brand raise and after a change to how lists are styled,
  outside the gate: `brand-markers` on every type page holding a `<ul>` in `dist/`.
- `bun run dev` (or `bun run catalog`): serve the catalog at `http://127.0.0.1:4330/`, the type
  pages at `/types/<type>/index.html`. Dev serves at the root; the build keeps the Pages base
  `/documents` and writes the type pages to `dist/types/`.
- `bun run build`: write the catalog to `dist/`, under scaffolding's `check-lock`.
- `bun run scaffolding fix` runs `eslint --fix`, then `prettier --write`.
- `bun run test` runs the fast Vitest suite on Bun, including the in-memory Astro component
  renders. For one fast test file, run `bun run test <file>`.
- `bun run scaffolding-explore` runs 512 cases per property with a fresh seed. Replay with `bun run scaffolding-explore --seed <seed>`.
- `bun --bun vitest run test/pages` runs the browser suite after `bun run build`.
- `bun run mutation` runs Stryker on Bun with a 15-minute limit, outside the gate, and writes
  `.stryker-reports/mutation.json`. The mutation config selects the fast parser, matcher, escaping
  and score suites.

## Releasing a change

1. Change the engine here, `bun run check` green, raise `version`. Before the commit, run Company
   OS's real names over this checkout: in os, `bun scripts/repo/documents-privacy.ts --package
<this checkout>`. Every push is public at once, so its gate in os, which reads the pinned
   release, comes too late (a client name reached history that way in v0.1.14). Then commit and
   push; once the push has landed, tag `v<version>` and push the tag: a tag pushed with a rejected
   `main` points at a commit `main` never holds.
2. A changed component changes rendered PDFs: render a real document of each changed type before
   and after and compare the pages.

## Behavioral rules

Project rules live in `.claude/rules/*.md`. Read and apply them each session. Claude loads them
natively. Codex and pi must read the directory themselves. Ignore the global `~/.claude/rules` set
in this repository. These project rules supersede it. The rules and skills under `.claude/` are
mirrored from the agent-config hub (`~/.claude/scripts/sync-agent-config.sh`): change them there,
never here.
