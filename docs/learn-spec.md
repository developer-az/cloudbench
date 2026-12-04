# Learn view: spec

Status: spec only, written 2026-12-03. No code exists for this yet.

The Learn view adds six small interactive lessons to Cloudbench. Each one works like the photo
journey in `src/pages/OpticalStory.tsx`: a dark stage with plain words on the left, a picture of
the current state on the right, and a row of step buttons underneath.

Contents: [Modules](#modules) · [Rules](#rules-for-every-module) · [Shared shell](#shared-shell) ·
[Build order](#build-order) · [Build 1: joins](#build-1-why-a-number-on-a-report-is-wrong) ·
[Build 2: pipeline](#build-2-pipeline-health-check) ·
[Build 3: handoff](#build-3-tests-as-the-time-zone-handoff) ·
[Build 4: incident](#build-4-incident-runbook) · [Build 5: trip](#build-5-the-photos-whole-trip) ·
[Build 6: Blue Planet](#build-6-blue-planet-explained) · [Done means](#done-means) ·
[Decisions to confirm](#decisions-to-confirm)

## Modules

| Slug | Module | What the reader sees and does | What it teaches |
|---|---|---|---|
| `trip` | The photo's whole trip | The photo story extended backwards: DNS lookup, TCP handshake, TLS, HTTP request, then down to light on fiber. Each step is labeled with its network layer. | What happens when you type a URL; how the IP layer sits on the optical layer |
| `opsim` | Blue Planet, explained | A small simulated network. Find the equipment it has (inventory), set up a service (orchestration), break a link and watch it get flagged (assurance), then an agent suggests a fix the reader approves or rejects. | What network automation and operations software (OSS) does; where AI agents fit, with a human approving |
| `joins` | Why a number on a report is wrong | Join two small tables and watch duplicate rows inflate a total. Switch between INNER and LEFT joins, and filter groups with HAVING. | SQL joins, the join fan-out bug, WHERE vs HAVING |
| `pipeline` | Pipeline health check | Ingest → validate → transform → load, with planted bad rows, missing values and a schema change. Each problem shows the check that catches it. | Data quality, tracing where a number came from, re-runs that don't duplicate data |
| `incident` | Incident runbook | A step-through phishing scenario: triage → contain → communicate → find the root cause. Includes a risk grid of likelihood × impact. | Incident response, risk prioritization, least privilege |
| `handoff` | Tests as the time-zone handoff | A failing test, the fix, then a passing CI run, framed as handing work to a teammate in another time zone. | Test-first habits and CI as the contract between distributed teams |

The table order is the order on the page. The build order is different; see
[Build order](#build-order). To avoid mix-ups, this spec names modules by slug and numbers only the
builds. **"Build module 1" means Build 1, the `joins` module.**

## Rules for every module

1. The first layer is plain language a fifth grader can follow. Technical detail goes in
   expandable `<details>` sections.
2. Every claim about a real product or company is dated and linked to its source. No invented
   metrics or customers.
3. All sample data is clearly fictional, and labeled "Made-up data" where it appears.
4. Interactive state works from the keyboard, and there is a reduced-motion fallback.
5. The module's logic lives in `src/lib/` with unit tests. Components only render what the
   functions return.
6. Each module passes `npm run build && npm test`. One module per commit. Don't deploy.

How each rule is checked:

| Rule | Check |
|---|---|
| Plain first layer | A data test fails if any first-layer sentence is longer than 25 words. A person still reads it aloud once; the test only catches drift. |
| Dated, linked claims | A data test requires every source to have an `https://` URL and a `readOn` date, and every step that names a real product or standard to list at least one source id. |
| Fictional data | Names come from the made-up town of Maple Hollow. Domains use `example.com` ([RFC 2606](https://www.rfc-editor.org/rfc/rfc2606)) and addresses use `192.0.2.0/24` ([RFC 5737](https://www.rfc-editor.org/rfc/rfc5737)). A data test rejects any other domain or IPv4 address in module data. |
| Keyboard | Every control is a native `<button>`, `<input>`, `<select>` or `<summary>`. No click handlers on `div`s or table rows. |
| Reduced motion | Under `prefers-reduced-motion: reduce`, all transitions are off and the state changes at once. Nothing plays by itself in either mode. |
| No deploy | Pushing to `main` deploys through `.github/workflows/pages.yml`. Work on a branch named `learn`, commit there, and do not push to `main`. |

Money in sample data is whole dollars or integer cents, never a float. Use `formatCents` from
`src/lib/money.ts` to print it.

## Shared shell

The shell ships in the same commit as Build 1.

### View and navigation

- Add `'learn'` to the `view` union in `src/App.tsx`, a "Learn" button in the `view-nav`, and a
  `LEARN_CHAPTERS` hash set beside `CLOUD_CHAPTERS`, so a link such as `#learn-joins` opens the
  view and scrolls to the module.
- The header's snapshot label and date (near `App.tsx` line 254) need a Learn case. Show
  "Learn · practice lessons" and no date, since the lessons use made-up data.
- `src/pages/LearnPage.tsx` is loaded with `lazy`, like the index and method views. It renders a
  short header, a `.story-nav` with one link per built module, and the modules in page order.
  Modules that are not built yet are left out; there are no "coming soon" cards.
- Each module is one component in `src/pages/learn/` (for example `JoinsModule.tsx`), rendered in
  a `<section id="learn-<slug>" aria-labelledby="learn-<slug>-title">`.

### Styles

Wrap the page in `<div className="optical-story learn">` so the tokens and heading rules in
`src/pages/optical-story.css` apply. Do not edit that file. New rules go in `src/pages/learn.css`,
scoped under `.learn`.

| Reused class | Used for |
|---|---|
| `.story-section-head` | Module title and its one-sentence promise |
| `.story-stage`, `.story-stage-copy`, `.story-stage-art` | The dark stage: words on the left, picture on the right |
| `.story-steps` | The step buttons. It is fixed at four columns, so `learn.css` sets `grid-template-columns: repeat(var(--steps), minmax(0, 1fr))` under `.learn` and keeps the two-column phone layout |
| `.story-disclosure` | "Read all the steps" and every "Go deeper" section |
| `.story-credit`, `.story-model-note` | Source lines and "Made-up data" notes |
| `.story-nav` | Links between modules |

Colors, type and spacing come from the existing tokens (`--story-field`, `--story-wash`,
`--story-line`, `--story-action`). Add no new colors. A new class is allowed only when no reused
class fits, such as a small data table inside the stage (`.learn-table`) or a two-option switch
(`.learn-seg`).

### The stepper pattern

Every module follows the same pattern as `OpticalStory.tsx`:

- State is one `step` index, plus the module's own controls.
- `.story-stage-copy` has `aria-live="polite"` and `aria-atomic="true"`, so a screen reader hears
  the new step.
- Step buttons carry `aria-pressed`. The reader moves with Tab and presses with Enter or Space.
- The picture in `.story-stage-art` is `aria-hidden` only when the same facts are in the copy.
  Tables with data the reader needs are real `<table>`s with a `<caption>`, and are not hidden.
- A "Read all the steps" disclosure lists every step as text. This is the fallback for readers
  who cannot or do not want to use the stage.
- A change is never shown by color alone. Highlighted rows also get a text mark such as "copy" or
  "dropped".

### Content and sources

Module words and sample data live in `src/data/learn-<slug>.json`, typed in `src/types.ts`, the
same way `ciena.json` holds the engineering lab's content. Every module file has this outline:

```ts
interface LearnModule<Step> {
  slug: string;
  title: string;
  promise: string;          // one sentence under the title
  steps: Step[];            // each has label, title, plain, and optional sourceIds
  deeper: { summary: string; text: string; sourceIds: string[] }[];
  sources: LearnSource[];
}

interface LearnSource {
  id: string;
  label: string;
  url: string;              // https only
  published?: string;       // the date the source gives for itself
  readOn: string;           // ISO date a person last opened it
  supports: string;         // the claim it backs
}
```

One shared test file, `src/lib/learn-data.test.ts`, runs the rule checks above against every
module file.

The source tables below have a Checked column. "2026-12-03" means the link loaded that day and
its title matched. Only the NIST SP 800-61 page and the Blue Planet platform page were read in
full. Before a module ships, a person opens each of its sources, confirms it says what the module
claims, and sets `readOn` to that day.

## Build order

| Build | Slug | Why here |
|---|---|---|
| 1 | `joins` | Smallest logic, no real-product claims, and it carries the shared shell. |
| 2 | `pipeline` | Reuses the table styles from Build 1. More state, still no outside claims. |
| 3 | `handoff` | Tiny logic. Proves the stepper works for a story with people in it. |
| 4 | `incident` | First module with choices and a grid. Sources are stable standards. |
| 5 | `trip` | Mostly content and sources. Needs new stage art for the layers. |
| 6 | `opsim` | Most logic and the most source risk, since it names a real product. |

One commit per build, each passing `npm run build && npm test` by itself.

---

## Build 1: Why a number on a report is wrong

Slug `joins`. Files: `src/lib/joins.ts`, `src/lib/joins.test.ts`, `src/data/learn-joins.json`,
`src/pages/learn/JoinsModule.tsx`.

### Reader's goal

See a total come out too high, find the join that caused it, and fix it. Afterwards the reader can
say why joining a table that has several rows per order repeats the order's amount.

### Data shape

The Maple Hollow bake sale. Amounts are whole dollars.

```ts
interface Order { id: number; customer: string; total: number }
interface Shipment { id: number; orderId: number; size: 'small' | 'large' }
```

| orders.id | customer | total |
|---|---|---|
| 1 | Ada | 20 |
| 2 | Ben | 15 |
| 3 | Cy | 30 |
| 4 | Dee | 10 |

| shipments.id | order_id | size |
|---|---|---|
| 101 | 1 | small |
| 102 | 1 | large |
| 103 | 2 | small |
| 104 | 3 | small |
| 105 | 3 | small |
| 106 | 3 | large |

The true total is $75. Dee's order has no boxes yet. These numbers are fixed, because the tests
and the copy both quote them:

| Query | Rows | SUM(total) | What went wrong |
|---|---|---|---|
| Orders only | 4 | $75 | Nothing |
| INNER JOIN shipments | 6 | $145 | Ada counted twice and Cy three times (+$80); Dee dropped (−$10) |
| LEFT JOIN shipments | 7 | $155 | Dee is back, the copies remain (+$80) |
| Count boxes per order first, then LEFT JOIN | 4 | $75 | Nothing |
| Count boxes per order first, then INNER JOIN | 3 | $65 | No copies, but Dee is dropped |

Grouping the INNER JOIN by order gives box counts of 2, 1 and 3:

| Filter | Orders returned |
|---|---|
| `HAVING COUNT(*) > 1` | 1 and 3 |
| `WHERE size = 'small'` then `HAVING COUNT(*) > 1` | 3 only |
| `WHERE COUNT(*) > 1` | An error: WHERE runs before the rows are grouped |

### Steps

| # | Button | First-layer message |
|---|---|---|
| 1 | Two lists | One list of orders, one list of boxes. Add up the orders: $75. |
| 2 | Join them | Put the lists side by side. An order with two boxes now appears twice, and its money is counted twice. The total says $145. |
| 3 | Change the join | INNER keeps only orders that have a box. LEFT keeps every order. Watch Dee leave and come back. |
| 4 | Filter the groups | WHERE picks rows before they are grouped. HAVING picks groups after they are counted. |
| 5 | Fix it | Count the boxes for each order first. Now each order has one row, and the total is $75 again. |

### Interactions

- **Join type** (from step 3): a two-button switch, INNER or LEFT, with `aria-pressed`.
- **Pick an order** (steps 2 and 3): each order row has a button. Pressing it marks that order's
  rows in the joined table and says how many copies there are: "Cy appears 3 times."
- **WHERE small boxes only** (step 4): a checkbox.
- **HAVING more than one box** (step 4): a checkbox. A third control, "Try WHERE COUNT(*) > 1",
  shows the error text and explains it.
- **Count boxes first** (step 5): a checkbox that swaps the raw join for the pre-counted one.
- The SQL for the current state is shown as text under the result table. A total line reads
  "This report says $145. The real total is $75." and is announced through the live region.

Go deeper sections: "Why the copies happen" (one-to-many joins), "Other ways to fix it"
(`COUNT(DISTINCT ...)` and when it hides the problem instead of fixing it), "WHERE, GROUP BY,
HAVING: the order SQL runs them in".

### Logic and tests

`src/lib/joins.ts` holds small pure functions. This is not a SQL engine.

| Function | Returns |
|---|---|
| `innerJoin(orders, shipments)` | One row per matching pair |
| `leftJoin(orders, shipments)` | The same, plus one row with empty shipment fields for each unmatched order |
| `copiesPerOrder(orders, shipments)` | `{ orderId, copies }` for every order, including 0 |
| `sumTotal(rows)` | The summed `total` |
| `boxesPerOrder(shipments, where?)` | `{ orderId, boxes }` after an optional row filter |
| `having(groups, minBoxes)` | Groups with more than `minBoxes` |
| `queryText(state)` | The SQL string for the current controls |

Tests assert:

- every row count and total in the two tables above;
- `copiesPerOrder` gives 2, 1, 3, 0;
- the overcount is explained exactly: `145 − 75 = 80 − 10`;
- `leftJoin` never returns fewer rows than `orders` has;
- joining after `boxesPerOrder` returns at most one row per order;
- WHERE then HAVING returns order 3 only, and HAVING alone returns 1 and 3;
- `queryText` contains `LEFT JOIN` exactly when the switch says LEFT, and `HAVING` exactly when
  that box is ticked;
- the input arrays are not changed.

### Sources

| Supports | Source | Published | Checked |
|---|---|---|---|
| How INNER and LEFT joins behave | [PostgreSQL docs, 2.6 Joins Between Tables](https://www.postgresql.org/docs/current/tutorial-join.html) | Living page, version 19 | 2026-12-03 |
| WHERE filters before grouping, HAVING after; no aggregates in WHERE | [PostgreSQL docs, 2.7 Aggregate Functions](https://www.postgresql.org/docs/current/tutorial-agg.html) | Living page, version 19 | 2026-12-03 |
| Join types, GROUP BY and HAVING in full | [PostgreSQL docs, 7.2 Table Expressions](https://www.postgresql.org/docs/current/queries-table-expressions.html) | Living page, version 19 | 2026-12-03 |

Link to the versioned path (`/docs/19/...`) in the module, so the text a reader lands on is the
text that was checked. The module says its SQL follows PostgreSQL, and that other databases agree
on everything shown here.

---

## Build 2: Pipeline health check

Slug `pipeline`. Files: `src/lib/pipeline.ts`, `src/lib/pipeline.test.ts`,
`src/data/learn-pipeline.json`, `src/pages/learn/PipelineModule.tsx`.

### Reader's goal

Follow a number on a report back to the rows it came from, see which check stops each bad row,
and see why running the same file twice should not change the answer.

### Data shape

The bake sale again. Prices are integer cents.

```ts
interface SourceFile { name: string; header: string[]; lines: string[][] }
interface RawRow { file: string; line: number; cells: Record<string, string> }
interface Sale { id: number; item: string; qty: number; priceCents: number; file: string; line: number }
type CheckId = 'schema' | 'not-null' | 'range' | 'unique';
interface Rejection { file: string; line: number; check: CheckId; reason: string }
interface ReportLine { item: string; qty: number; revenueCents: number; from: { file: string; line: number }[] }
```

`sales-2026-01-05.csv`, header `id,item,qty,price_cents`:

| Line | id | item | qty | price_cents | Planted problem | Caught by |
|---|---|---|---|---|---|---|
| 2 | 1 | cookie | 3 | 200 | | |
| 3 | 2 | cookie | 2 | 200 | | |
| 4 | 3 | muffin | 1 | 300 | | |
| 5 | 4 | cookie | (blank) | 200 | Missing value | `not-null` |
| 6 | 5 | muffin | -2 | 300 | Impossible value | `range` |
| 7 | 2 | cookie | 2 | 200 | Same id as line 3 | `unique` |
| 8 | 6 | muffin | 4 | 300 | | |

`sales-2026-01-06.csv` has the header `id,item,quantity,price_cents`. The `qty` column was
renamed, which the `schema` check catches before any row is read. Its rows are id 7 (cookie, 2,
200) and id 8 (muffin, 1, 300).

Fixed results, quoted by the tests and the copy:

| Checks on | Rows passed | Run total | Note |
|---|---|---|---|
| All | 4 | $25.00 | Cookies 5 for $10.00, muffins 5 for $15.00; 3 rows set aside |
| All but `unique` | 5 | $29.00 | Line 7 is counted again |
| All but `range` | 5 | $19.00 | Minus two muffins |
| All but `not-null` | 5 | $25.00 | The blank is read as 0. The total looks right and the row count is wrong |
| None | 7 | $23.00 | |

| Loading | After one run | After the same run twice |
|---|---|---|
| Append every row | 4 rows, $25.00 | 8 rows, $50.00 |
| Load by id | 4 rows, $25.00 | 4 rows, $25.00 |

After the second day's file is mapped and loaded by id, the warehouse holds 6 rows and $32.00.

### Steps

| # | Button | First-layer message |
|---|---|---|
| 1 | Ingest | Read the file. Stamp each row with the file and line it came from. |
| 2 | Validate | Test each row. Rows that fail are set aside with the reason, not thrown away. |
| 3 | Transform | Multiply and add up. Press a number to see the rows that made it. |
| 4 | Load | Save the good rows where the report can read them. |
| 5 | Tomorrow's file | Someone renamed a column. The pipeline stops and says which one. |
| 6 | Run it twice | The same file arrives again. A careful pipeline gives the same answer. |

### Interactions

- **Checks** (step 2): three checkboxes for `not-null`, `range` and `unique`. Turning one off
  moves its row out of the set-aside list and changes the previewed total.
- **Trace a number** (step 3): each report figure is a button. Pressing it marks the source rows
  and lists them as text: "from sales-2026-01-05.csv lines 2 and 3".
- **Schema check** (step 5): a checkbox. On, the run stops with "expected column qty, found
  quantity". Off, every quantity is blank. A "Map quantity to qty" button fixes the file and lets
  the run finish.
- **Load mode** (step 6): a two-button switch, "Append" or "Load by id", and a "Run again" button
  with a run counter.
- Steps 4 to 6 always run with every row check on, so the reader changes one thing at a time.

Go deeper sections: "Checks as database constraints" (NOT NULL, CHECK, UNIQUE), "Why set rows
aside instead of deleting them", "Idempotent loads" (the word, and `INSERT ... ON CONFLICT`),
"Lineage" (the word for tracing a number).

### Logic and tests

| Function | Returns |
|---|---|
| `ingest(file)` | `RawRow[]` with file and line stamped |
| `checkSchema(file, expected, mapping?)` | A `Rejection` for the whole file, or `null` |
| `validate(rows, enabled)` | `{ passed: Sale[]; rejected: Rejection[] }` |
| `transform(sales)` | `ReportLine[]`, each with its source lines |
| `load(warehouse, sales, mode)` | A new warehouse; `mode` is `'append'` or `'by-id'` |
| `runPipeline(files, options)` | Everything above for one run |

Tests assert:

- every row count and total in the two results tables;
- each planted row is rejected by the named check and by no other;
- a rejection carries the file, line and a reason a person can read;
- `passed.length + rejected.length` equals the number of rows read;
- each `ReportLine.from` lists exactly the rows that add up to its figures;
- the renamed column fails `checkSchema` with a message naming both column names, and passes once
  the mapping is given;
- loading by id twice equals loading once; appending twice doubles rows and total;
- after both files, 6 rows and 3,200 cents;
- no function changes its inputs.

### Sources

| Supports | Source | Published | Checked |
|---|---|---|---|
| NOT NULL, CHECK and UNIQUE as rules a database enforces | [PostgreSQL docs, 5.5 Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html) | Living page, version 19 | 2026-12-03 |
| Loading by key without duplicates (`ON CONFLICT`) | [PostgreSQL docs, INSERT](https://www.postgresql.org/docs/current/sql-insert.html) | Living page, version 19 | 2026-12-03 |

The first layer names no product. The pipeline is a teaching model, and the copy says so.

---

## Build 3: Tests as the time-zone handoff

Slug `handoff`. Files: `src/lib/handoff.ts`, `src/lib/handoff.test.ts`,
`src/data/learn-handoff.json`, `src/pages/learn/HandoffModule.tsx`.

### Reader's goal

See how a failing test tells a teammate exactly what is wrong while the author is asleep, and how
a green run tells the author it is fixed.

### The story

Priya works in Pune and Mateo works in Denver. Both are made up. Their working days do not
overlap. Priya notices the bake sale report puts late-night sales on the wrong day. She writes a
test that fails, pushes it and goes home. Mateo reads the test, makes it pass and pushes. The
checks go green. Priya sees the green run in the morning.

The bug is itself about time zones: the code finds a sale's day by reading the UTC date, not the
date where the sale happened.

### Data shape

```ts
interface DayCase { name: string; instant: string; zone: string; expected: string }
interface CaseResult extends DayCase { received: string; pass: boolean }
```

| Case | Instant (UTC) | Zone | Expected day | UTC-only code gives |
|---|---|---|---|---|
| Late night in Denver | 2026-03-02T06:30:00Z | America/Denver | 2026-03-01 | 2026-03-02 (fails) |
| Just after midnight in Pune | 2026-03-01T19:00:00Z | Asia/Kolkata | 2026-03-02 | 2026-03-01 (fails) |
| Midday in Denver | 2026-03-01T19:00:00Z | America/Denver | 2026-03-01 | 2026-03-01 (passes) |

The third case shows why the bug hid: most sales happen in the daytime.

### Steps

| # | Button | First-layer message |
|---|---|---|
| 1 | The note | "The dates look off?" is hard to act on. A test says exactly what should happen. |
| 2 | Red | Priya's test fails. It shows what she expected and what the code gave. |
| 3 | Green | Mateo changes one thing. The same test passes. |
| 4 | The checks | A computer runs every test on every change, so nobody has to remember to. |
| 5 | Morning | Priya opens her laptop. Green means done. No meeting was needed. |

### Interactions

- **Run the tests** (steps 2 and 3): a button that really calls the function on the three cases
  in the browser and prints expected, received and pass or fail for each. Nothing in the red or
  green output is typed by hand.
- **Before and after** (step 3): a two-button switch between the UTC-only code and the fixed
  code, shown as text. Running the tests uses whichever is selected.
- **Two clocks**: each step shows the local time in Pune and in Denver for a fixed moment in the
  story, worked out with `Intl.DateTimeFormat`. It never reads the real clock, so the page is the
  same every time.
- **The checks** (step 4): a list of `npm ci`, `npm test` and `npm run build`, each marked passed.
  These are the steps this repository's `.github/workflows/pages.yml` runs. The list is labeled
  "Simulated run".

Go deeper sections: "Red, green, refactor", "What CI is", "Why a test beats a message when nobody
is awake to answer".

### Logic and tests

| Function | Returns |
|---|---|
| `dayOf(instant, zone)` | The calendar day in that zone, as `YYYY-MM-DD` |
| `dayOfUtcOnly(instant)` | The buggy version, kept so the page can run it |
| `runCases(fn, cases)` | `CaseResult[]` |
| `localTime(instant, zone)` | `HH:mm` in that zone |

Tests assert:

- `dayOf` passes all three cases;
- `dayOfUtcOnly` fails the first two and passes the third;
- `runCases` reports expected and received for a failing case;
- `localTime` gives 05:30 in Denver when it is 18:00 in Pune on 2026-03-02;
- an unknown zone name throws a clear error.

### Sources

| Supports | Source | Published | Checked |
|---|---|---|---|
| Write the failing test first, then the code | [Martin Fowler, Test Driven Development](https://martinfowler.com/bliki/TestDrivenDevelopment.html) | Date shown on the page | 2026-12-03 |
| Every change is built and tested automatically | [Martin Fowler, Continuous Integration](https://martinfowler.com/articles/continuousIntegration.html) | Date shown on the page | 2026-12-03 |
| The test runner this repository uses | [Vitest guide](https://vitest.dev/guide/) | Living page | 2026-12-03 |
| What runs the checks for this repository | [GitHub Actions documentation](https://docs.github.com/en/actions) | Living page | 2026-12-03 |

Copy the publication dates from the two Fowler pages when building; they were not recorded here.

---

## Build 4: Incident runbook

Slug `incident`. Files: `src/lib/incident.ts`, `src/lib/incident.test.ts`,
`src/data/learn-incident.json`, `src/pages/learn/IncidentModule.tsx`.

### Reader's goal

Work through a made-up phishing incident in a sensible order, say why each step comes when it
does, and rank a short list of risks by likelihood and impact.

### The scenario

At the Maple Hollow Library, Sam at the front desk gets an email saying a password is about to
expire, and types the password into a fake page. Everyone and everything here is made up.

### Data shape

```ts
interface Choice { id: string; label: string; outcome: string; quality: 'best' | 'costly' | 'worse' }
interface RunbookStep { id: 'triage' | 'contain' | 'communicate' | 'root-cause'; label: string; title: string; plain: string; choices: Choice[] }
interface System { id: string; name: string; sensitive: boolean }
interface Account { name: string; canReach: string[] }      // system ids
interface Risk { id: string; name: string; likelihood: 1 | 2 | 3; impact: 1 | 2 | 3 }
```

Each step offers three choices: one best, one that works but costs more than it should, and one
that makes things worse.

| Step | Best | Costly | Worse |
|---|---|---|---|
| Triage | Find out whether the password was typed, and what Sam's account can open | Email all staff before knowing anything | Wait and see |
| Contain | Change the password, sign the account out everywhere, add a second sign-in check | Switch off the whole library network | Delete the email from Sam's inbox only |
| Communicate | Tell staff what the fake email looks like and where to report it; tell the manager what is known and not known | Say nothing until everything is certain | Name Sam in an all-staff email |
| Root cause | Ask why the email got through and why one account could open so much; write fixes with owners | Close it because nothing was taken | Blame Sam and close it |

There is no score and no failure screen. Every choice shows what happens next and why, and the
reader can pick again.

Systems: loans desk, member records (sensitive), payroll (sensitive), building door codes
(sensitive). Two versions of Sam's account:

| Account | Can reach | Systems exposed | Sensitive ones |
|---|---|---|---|
| Only what the job needs | Loans desk | 1 | 0 |
| Everything | All four | 4 | 3 |

Risk grid, scored as likelihood × impact:

| Risk | Likelihood | Impact | Score | Band |
|---|---|---|---|---|
| Staff reuse one password | 3 | 3 | 9 | High |
| Shared front-desk login | 3 | 2 | 6 | High |
| Old laptop without updates | 2 | 2 | 4 | Medium |
| No backup of the member list | 1 | 3 | 3 | Medium |
| Printer runs out of paper | 3 | 1 | 3 | Medium |

Bands: 1 to 2 low, 3 to 4 medium, 6 to 9 high. Ties go to the higher impact, then to the name in
alphabetical order, which is why the backup sits above the printer.

### Steps

| # | Button | First-layer message |
|---|---|---|
| 1 | Triage | First find out what happened and how big it could be. |
| 2 | Contain | Stop it from spreading before you clean up. |
| 3 | Communicate | Tell the right people what you know, and what you do not know yet. |
| 4 | Root cause | Ask why it could happen, not who to blame. Then fix that. |
| 5 | What to fix first | You cannot fix everything today. Rank each risk by how likely it is and how bad it would be. |

### Interactions

- **Choices** (steps 1 to 4): a radio group per step. The outcome text appears in the live region.
- **Account access** (steps 1 and 2): a two-button switch between the two versions of Sam's
  account. The list of exposed systems updates. This is the least-privilege lesson: the same
  mistake, a much smaller problem.
- **Risk grid** (step 5): each risk has two `<select>`s, likelihood and impact, each 1 to 3. The
  3 × 3 grid and the ranked list update. The grid is a real table with row and column headers,
  and the ranked list is an `<ol>`, so the order can be read without seeing the grid.
- **Timeline**: a text list of what the reader chose, in order, to read back as the runbook.

Go deeper sections: "Why contain before you investigate fully", "Blameless reviews", "Least
privilege", "How real risk scales differ from this 3 × 3 grid".

### Logic and tests

| Function | Returns |
|---|---|
| `riskScore(risk)` | `likelihood × impact` |
| `riskBand(score)` | `'low'`, `'medium'` or `'high'` |
| `rankRisks(risks)` | A new array in priority order |
| `gridCell(risks, likelihood, impact)` | The risks in that cell |
| `blastRadius(account, systems)` | `{ exposed: System[]; sensitive: System[] }` |
| `outcomeFor(steps, stepId, choiceId)` | The chosen `Choice` |
| `timeline(steps, picks)` | The picks as ordered text lines |

Tests assert:

- all five scores and bands in the table;
- the ranked order, including both tie-break rules;
- band edges at scores 2, 3, 4 and 6;
- raising a risk's likelihood or impact never moves it down the ranked list;
- the narrow account exposes 1 system and 0 sensitive; the wide account exposes 4 and 3;
- every step has exactly one `best` choice;
- `rankRisks` does not change its input.

### Sources

| Supports | Source | Published | Checked |
|---|---|---|---|
| Incident response as part of managing risk; current US federal guidance | [NIST SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) | April 2025 | 2026-12-03 |
| Likelihood and impact as the two parts of a risk rating | [NIST SP 800-30 Rev. 1](https://csrc.nist.gov/pubs/sp/800/30/r1/final) | September 2012 | 2026-12-03 |
| Least privilege (control AC-6) | [NIST SP 800-53 Rev. 5](https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final) | September 2020, updated December 2020 | 2026-12-03 |
| What phishing looks like and how to report it | [CISA, Recognize and Report Phishing](https://www.cisa.gov/secure-our-world/recognize-and-report-phishing) | Living page | 2026-12-03 |
| Roles and communication during an incident | [Google SRE book, Managing Incidents](https://sre.google/sre-book/managing-incidents/) | 2016 | 2026-12-03 |
| Blameless root-cause reviews | [Google SRE book, Postmortem Culture](https://sre.google/sre-book/postmortem-culture/) | 2016 | 2026-12-03 |

Two things the copy must say plainly. The four steps are a teaching outline, not NIST's wording:
SP 800-61 Rev. 3 organizes the work around the Cybersecurity Framework 2.0 functions, and it
replaced Rev. 2 and its four-phase life cycle. The 3 × 3 multiplied grid is also a simplification;
SP 800-30 uses qualitative scales that each organization defines for itself.

---

## Build 5: The photo's whole trip

Slug `trip`. Files: `src/lib/trip.ts`, `src/lib/trip.test.ts`, `src/data/learn-trip.json`,
`src/pages/learn/TripModule.tsx`.

### Reader's goal

Name, in order, what happens between typing an address and seeing the photo, and say which layer
each step belongs to. Then see that all of it rides inside the light the photo journey already
showed.

### Data shape

```ts
type Layer = 'application' | 'security' | 'transport' | 'internet' | 'link' | 'optical';
interface TripStep {
  id: string; label: string; title: string; plain: string;
  layer: Layer;
  wrapper?: string;                       // what this step puts around the data
  exchange?: { from: 'you' | 'them'; says: string }[];
  sourceIds: string[];
}
```

Example values are reserved for documentation: `photos.example.com` and `192.0.2.10`.

| # | Button | Layer | First-layer message | Wrapper it adds |
|---|---|---|---|---|
| 1 | Type the address | Application | You ask for a photo by name. | |
| 2 | Look up the name | Application (DNS) | Computers find each other by number. Your phone asks a directory for the number that goes with the name. | |
| 3 | Say hello | Transport (TCP) | Your phone and the server swap three short messages, so each knows the other is listening. | |
| 4 | Agree on a secret | Security (TLS) | They agree on a secret code, and the server proves who it is. Now nobody in between can read along. | TLS record |
| 5 | Ask for the photo | Application (HTTP) | Your phone says "please send photo.jpg". The server says "OK" and sends it. | HTTP message |
| 6 | Cut into packets | Transport and internet (TCP, IP) | The photo is cut into small pieces. Each gets an address label. Routers pass them along, one hop at a time. | TCP segment, IP packet |
| 7 | Cross one link | Link (Ethernet, Wi-Fi) | For each hop, the packet rides in a frame meant for just that cable or radio. | Frame |
| 8 | Become light | Optical | On the long hops, the frames ride inside laser light in glass. This is where the photo journey begins. | OTN frame on a wavelength |

Step 8 links to `#journey` on the optical view.

### Interactions

- **Step buttons**: eight steps. On a phone they wrap to two columns.
- **The exchange** (steps 2 to 5): a short list of who says what, such as "You: SYN", "Them:
  SYN-ACK", "You: ACK". A "Next message" button shows them one at a time, and "Show all" shows
  the list at once. Under reduced motion the full list is shown from the start.
- **Wrap and unwrap** (steps 4 to 8): the picture is a set of nested boxes, one per wrapper. A
  two-button switch, "Sending" or "Arriving", shows the boxes going on or coming off. Each box is
  labeled with its layer in words, never by color alone.
- **Layer list**: a fixed list of the six layers beside the picture, with the current one marked
  `aria-current="step"`.

Go deeper sections: "The layer names" (the four TCP/IP layers, how the seven OSI numbers map to
them, and why TLS and optical transport do not fit neatly), "When steps are skipped" (cached DNS
answers, connections that are reused), "HTTP/3" (QUIC runs on UDP and folds steps 3 and 4
together), "IP over optical" (routers see a link; underneath, a transponder puts the frames in an
OTN frame on one wavelength, and amplifiers and ROADMs never read the packets).

No timings are shown. The site has no measured number for these steps, and invented milliseconds
would break the rules. The deeper text may point to the measured TLS handshakes on the Method page.

### Logic and tests

| Function | Returns |
|---|---|
| `layerOf(steps, stepId)` | The step's layer |
| `wrappersAt(steps, stepIndex, direction)` | The nested wrappers, outermost first |
| `exchangeAt(step, count)` | The first `count` messages of a step's exchange |
| `layerDepth(layer)` | A number, so order can be compared |

Tests assert:

- the eight steps exist in this order;
- after step 8 when sending, the wrappers from the outside in are OTN frame, frame, IP packet,
  TCP segment, TLS record, HTTP message;
- "Arriving" is the exact reverse order of removal;
- wrappers only ever grow as the sending steps advance;
- the TCP exchange is SYN, SYN-ACK, ACK;
- every step cites at least one source;
- every domain in the data is under `example.com` and every IPv4 address is in `192.0.2.0/24`.

### Sources

| Supports | Source | Published | Checked |
|---|---|---|---|
| The four internet layers | [RFC 1122](https://www.rfc-editor.org/rfc/rfc1122) | October 1989 | 2026-12-03 |
| The seven-layer OSI model | [ITU-T X.200](https://www.itu.int/rec/T-REC-X.200/en) | July 1994 | 2026-12-03 |
| DNS turns names into addresses | [RFC 1034](https://www.rfc-editor.org/rfc/rfc1034), [RFC 1035](https://www.rfc-editor.org/rfc/rfc1035) | November 1987 | 2026-12-03 |
| The TCP three-way handshake | [RFC 9293](https://www.rfc-editor.org/rfc/rfc9293) | August 2022 | 2026-12-03 |
| The TLS 1.3 handshake | [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446) | August 2018 | 2026-12-03 |
| HTTP requests and responses | [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110) | June 2022 | 2026-12-03 |
| HTTP/3 and QUIC | [RFC 9114](https://www.rfc-editor.org/rfc/rfc9114), [RFC 9000](https://www.rfc-editor.org/rfc/rfc9000) | June 2022, May 2021 | 2026-12-03 |
| IP packets and addresses | [RFC 791](https://www.rfc-editor.org/rfc/rfc791), [RFC 8200](https://www.rfc-editor.org/rfc/rfc8200) | September 1981, July 2017 | 2026-12-03 |
| The OTN frame that carries client signals over a wavelength | [ITU-T G.709](https://www.itu.int/rec/T-REC-G.709/en) | Edition in force on the page | 2026-12-03 |
| Example domains and addresses | [RFC 2606](https://www.rfc-editor.org/rfc/rfc2606), [RFC 5737](https://www.rfc-editor.org/rfc/rfc5737) | June 1999, January 2010 | 2026-12-03 |

G.709 is already cited in `src/data/ciena.json`. The module names no vendor in its first layer.

---

## Build 6: Blue Planet, explained

Slug `opsim`. Files: `src/lib/opsim.ts`, `src/lib/opsim.test.ts`, `src/data/learn-opsim.json`,
`src/pages/learn/OpsimModule.tsx`.

### Reader's goal

Say in one sentence each what inventory, orchestration and assurance do, and point to the moment
where a person stays in charge when software suggests a change.

### What this module is and is not

It is a teaching simulation of the jobs this kind of software does. It is not Blue Planet's
interface, and it does not show how Blue Planet behaves. The module says this at the top, in
these words or close to them:

> This is a small made-up network that shows the kinds of jobs operations software does. It is
> not a copy of Blue Planet.

Two more statements the copy must make:

- The "agent" in the simulation is a few lines of ordinary code that looks for another path. It
  is not an AI model. Real products use AI to make suggestions like this one.
- The approve-or-reject step is this lesson's design. It is not a description of how any product
  handles approvals. No source read for this spec says how Blue Planet does.

### Data shape

```ts
interface Site { id: string; name: string }
interface Link { id: string; a: string; z: string; capacityG: number; usedG: number; up: boolean }
interface Network { sites: Site[]; links: Link[] }
interface Service { id: string; from: string; to: string; sizeG: number; path: string[]; state: 'up' | 'down' }
interface Proposal { serviceId: string; newPath: string[]; changes: { linkId: string; usedBefore: number; usedAfter: number }[]; warnings: string[] }
interface LogEntry { step: number; actor: 'you' | 'software'; text: string }
```

Five sites named for trees, with six links of 400G each:

| Link | Between | Already used |
|---|---|---|
| L1 | Alder and Birch | 100G |
| L2 | Birch and Cedar | 100G |
| L3 | Alder and Dogwood | 300G |
| L4 | Dogwood and Cedar | 0G |
| L5 | Dogwood and Elm | 200G |
| L6 | Elm and Cedar | 200G |

The walk-through that the tests pin down:

1. The reader sets up a 100G service from Alder to Cedar. Two paths have two hops. The tie goes to
   the lowest link ids, so the path is L1, L2. Both links now show 200G used.
2. The reader breaks L2. The service is flagged down. No other link is flagged.
3. The software proposes L3, L4, and warns that this uses the last free 100G between Alder and
   Dogwood.
4. Approve: the service is up on L3, L4. L3 shows 400G used, and L1 is back to 100G. Reject:
   nothing changes, and the service stays down until the reader presses "Repair the link".
5. Either way, the log records who decided what.

### Steps

| # | Button | First-layer message |
|---|---|---|
| 1 | Inventory | Before you can change a network, you need a list of what is in it. |
| 2 | Orchestration | Ask for a connection between two places. The software works out the path and sets it up at every stop. |
| 3 | Assurance | Something breaks. The software notices, and tells you who is affected. |
| 4 | A suggested fix | The software suggests a way around the break, and shows what it would change. You decide. |
| 5 | The record | Every change is written down with who approved it. |

### Interactions

- **Inventory** (step 1): the sites and links as a table of name, ends, capacity, used and free.
  A "Sort by free space" button reorders it.
- **Set up a service** (step 2): two `<select>`s for the ends, a `<select>` for the size, and a
  "Set it up" button. The chosen path is listed in words and marked on the map. If there is no
  room, the module says which link is full.
- **Break a link** (step 3): a `<select>` of links and a "Break it" button. Affected services are
  listed by name. "Repair the link" undoes it.
- **Approve or reject** (step 4): the proposal as a short before-and-after table with its
  warnings, then two buttons. Focus moves to the result message after either one.
- **Reset**: returns the network to its starting state.
- The map is an inline SVG with a text equivalent, the links table, always on the page. Link
  state is shown with a word ("down") and a dashed line, not by color alone.

Go deeper sections: "OSS, in one paragraph", "Inventory, orchestration and assurance in Blue
Planet's own product list" (dated), "Where AI agents come in" (dated), "Why a person approves".

### Logic and tests

All functions are pure and return new objects.

| Function | Returns |
|---|---|
| `freeG(link)` | Capacity minus used |
| `findPath(network, from, to, sizeG)` | Link ids for the fewest-hop path with room on every up link, ties by lowest link ids; or `null` |
| `provision(network, services, request)` | New network and services, or a reason it cannot be done |
| `failLink(network, linkId)` / `repairLink(network, linkId)` | A new network |
| `impacted(services, network)` | Services whose path crosses a down link |
| `proposeFix(network, service)` | A `Proposal`, or `null` when there is no other path |
| `applyFix(network, services, proposal)` | New network and services, with the old path's capacity released |
| `record(log, entry)` | A new log |

Tests assert:

- every number in the walk-through above;
- `findPath` returns `null` when no path has room, and never uses a down link;
- setting up the same service id twice reserves capacity once;
- breaking L2 flags exactly the services that cross L2;
- a proposal never includes a down link and never exceeds any link's capacity;
- the warning appears exactly when a link would reach zero free capacity;
- rejecting leaves the network and services deeply equal to what they were;
- approving then repairing never double-counts capacity: used capacity on every link equals the
  sum of the services crossing it plus the starting load;
- every state change adds one log entry with the right actor;
- no function changes its inputs.

### Sources

Only these claims about the real product may appear, each with its date and link:

| Claim | Source | Published | Checked |
|---|---|---|---|
| Blue Planet is a division of Ciena | [Blue Planet press release, DTW25](https://www.blueplanet.com/about/press-releases/2025/blue-planet-showcases-agentic-ai-framework-at-dtw25) | 12 June 2025 | Text read 2026-12-03 through search; the page refused an automated fetch |
| Its product list includes Inventory, Orchestration, Unified Assurance and Analytics, Configuration and Change Management, and AI Studio | [Blue Planet Cloud Native Platform](https://www.blueplanet.com/cloud-native-platform) | Living page | 2026-12-03 |
| Blue Planet introduced an agentic AI framework for OSS, with AI Studio for building agents across inventory, orchestration and assurance | The same DTW25 press release | 12 June 2025 | As above |
| Blue Planet announced Configuration and Change Management, with pre-built agents for drift detection, compliance validation and change risk assessment | [Ciena investor news](https://investor.ciena.com/news/news-details/2026/Blue-Planet-Brings-Trust-to-Autonomous-Networks-with-New-Configuration-and-Change-Management-Solution/default.aspx) | 17 June 2026 | Text read 2026-12-03 through search; the page refused an automated fetch |
| What each product does, in Blue Planet's words | Product pages for [Inventory](https://www.blueplanet.com/products/inventory), [Orchestration](https://www.blueplanet.com/products/orchestration), [Unified Assurance and Analytics](https://www.blueplanet.com/products/unified-assurance-and-analytics), [AI Studio](https://www.blueplanet.com/products/ai-studio) | Living pages | Not opened. Linked from the platform page; open each in a browser before quoting |

Left out on purpose:

- The percentages on the platform page (for example "93% faster service delivery"). They are
  vendor marketing figures with no method shown.
- Customer names. The first version names none. If one is added later, it needs its own dated
  press release.
- Any statement about how Blue Planet handles approvals, how accurate its agents are, or what it
  costs.

`src/data/ciena.json` already links Blue Planet for the engineering lab. Reuse that entry's
wording for the one-line description, so the two places agree.

---

## Done means

For each build:

- [ ] The module appears in the Learn view and in its `.story-nav`.
- [ ] Every step can be reached and every control used with the keyboard alone. Focus is always
      visible.
- [ ] With reduced motion on, nothing moves and nothing is missing.
- [ ] "Read all the steps" contains everything the stage shows.
- [ ] It reads correctly at 360 px wide and in the dark theme.
- [ ] The module's logic tests and `learn-data.test.ts` pass.
- [ ] Every source has a `readOn` date from the day someone opened it.
- [ ] `npm run build && npm test` passes.
- [ ] One commit on the `learn` branch. Nothing pushed to `main`.

After Build 6, in a separate commit: add Learn to the README (the "What it does" section, the
"Who it is for" table and the path table), with a screenshot.

## Decisions to confirm

These were chosen while writing the spec. Each is cheap to change before its build starts.

1. **Incident scenario.** Phishing, not an outage, because it teaches least privilege directly.
   An outage version could be added later as a second scenario in the same module.
2. **The agent is plain code.** The `opsim` agent is a path search, and the page says so. Calling
   a real AI model would need a backend and a key, which this site does not have.
3. **No customer names in `opsim`.** A dated press release naming a Blue Planet customer exists
   (19 February 2026), but the first version leaves customers out.
4. **Shell ships with Build 1.** This keeps "one module per commit" without a separate empty
   commit for the Learn view.
5. **Branch.** Work happens on `learn`, because any push to `main` deploys.
