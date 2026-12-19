# Development

Notes for anyone changing the code. If you only want to use the app, see the [README](../README.md) and the [user guide](user-guide.md).

## Ground rules

- UK English in the interface, comments, file names and documentation.
- Public text (the README, these docs, the wording in the app and commit messages) is plain prose: no em or en dashes, no bold labels in lists, no staged openers or closers.
- Kilograms and metres only. A report in other units is refused.
- Wording: weight is what an object weighs (array weight, total weight, additional weight). Load is what a pickup or a motor carries (motor load, pickup load). Never mass.
- The PDF is the source of truth. The engine copies what it prints. The only things it works out are the ones the owner has approved: the ground offset taken off a height, the plan spacing between two pickups, an auto cable pick's place, an additional weight added to a pickup's load and to its array's total, and, for a cable bridge the person types, the positions, heights, length, tilt, shares and pickup loads. A cable bridge load, and the weight of an auto cable pick or custom point, are never added to any array's load or total.
- The app is a tool for the crew and a starting point for a rigging plan. It is not a calculator, a finished plan or an engineering sign-off. Test a new idea against that, and raise it with the owner before building it.
- Never guess. Anything unreadable becomes a problem that names the array, not a made-up figure.
- No server, accounts, tracking or outside network calls.
- Real names, venues and email addresses do not go into fixtures, examples or tests. The repo is public.
- Source files use LF line endings, as `.gitattributes` sets (`* text=auto eol=lf`). A script that edits a file must keep them.
- Every new dependency needs a reason in the pull request.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server at http://localhost:5173/ |
| `npm run build` | Typecheck, then a production build into `dist/` with the strict CSP added |
| `npm run preview` | Serves the production build at http://localhost:4173/ |
| `npm run typecheck` | TypeScript in strict mode, for the app and for the service worker |
| `npm run lint` | ESLint over the whole tree, including the rule that keeps the engine pure |
| `npm test` | All unit, property and render tests, with Vitest |
| `npm run e2e` | Playwright tests on Chromium, Firefox, iPhone SE (WebKit) and Android (Pixel 7), against the production build. Run `npx playwright install` once first |
| `npm run e2e:chromium` | The same on Chromium only |
| `npm run ci` | Typecheck, lint, tests and build, as CI runs them (CI also runs the e2e tests) |
| `npm run extract:fixtures` | Rebuilds the anonymised fixtures from the PDFs in `reference/` |
| `npm run icons` | Renders the icons in `public/` from `favicon.svg` |

`npm run ci` must pass before a push.

Playwright builds the app and serves `dist/` on port 4173 itself. If a preview server is already running there it reuses it, so stop a stale one first. Set `E2E_BASE_URL` to run the suite against a deployed site instead. Locally it runs three workers. A full run under load can show a timeout or two, so rerun that spec alone before worrying. `npx playwright test --project=chromium --workers=2` is a gentler run. The phone project is `iphone-se`, and `android` is the other one. Firefox may not start on Windows. CI on Linux runs it, so use `npm run e2e:chromium` locally if it will not launch.

ESLint reads the whole tree. A stray worktree in `.claude/worktrees` makes `npm run lint` fail, so run `npx eslint src e2e` while one exists.

## Layout

| Path | Contents |
|---|---|
| `src/engine/` | Pure parser and the rules that work on the report: lines of positioned text in, a report and a list of problems out, then the sheet model, the plot geometry, carts, patches, mirrors, weights, cable bridges and typed numbers |
| `src/schema/` | Zod schema for the report and the saved file, with plain-English errors that name the field |
| `src/engine/patch.ts` | The cable patch: the digits, the chip colours, and how a patch follows an array through Update from PDF |
| `src/engine/sheet.ts` | What each fly sheet card and rigging row shows, including the one height subtraction |
| `src/files/` | Reading a PDF with pdf.js, the document model, saving and opening files, migrations, revisions, file names, autosave, sharing and launching |
| `src/ui/` | The React interface. It displays engine results and works nothing out itself |
| `src/print/` | The print sheet, the card content shared with the image export, the PDF, the plot layout, the DXF and the QR code |
| `src/testing/` | A seeded random generator, a report renderer and a tiny PDF builder for tests |
| `e2e/` | Playwright tests, with PDFs built from the committed fixtures, and `helpers.ts` |
| `fixtures/` | Anonymised text extracted from the sample reports |
| `reference/` | The sample PDFs (kept out of git, see below) |
| `scripts/` | `extract-fixtures.mjs` and `make-icons.mjs` |
| `.github/workflows/` | `ci.yml` and `deploy.yml` |

The engine may not touch the DOM, storage, pdf.js or other layers. ESLint enforces this.

## How reading works

pdf.js gives each piece of text with its page and position. The engine groups pieces into lines by height, then walks the lines in order. Group headings, source headings and the physical configuration section are read. From the acoustic configuration section only what the tuning sheet shows is read (see Tuning sheet below).

The enclosure table is read by column position, not by order, because some cells are blank (a sub has no angle) and values are right aligned under their headings. A page break repeats the table heading and the parser carries on.

A stacked array may print a `# fixations:` count and one line for each fixation, such as `Front right fixation position (X; Y; Z, m): Fr (-2.84; 4.6; 1)`. The parser keeps the count and, for each line, the name as printed (Fr, Fl, Rr, Rl) with X, Y and Z. Both fields are optional on an array, so an array without the lines is unchanged. The lines were seen only in sample E, on its eight KARA II stacks, always four with a Z of 1. A repeated `# fixations:` line, or the same name on two lines, raises a check. Both positions are kept and the last count is used. No other wording is read: any other line that looks like a fixation is reported as not understood.

A report can name the pickups of an array left and right, as the KS28 arrays of a rigid style table do: `Front left pickup position (X; Y; Z, m): EXT (11.1; 11.15; 13.86)` and `Front left motor load: 323.5 kg`, and the same with right. The parser keeps `which` as the slot (left is `front`, right is `rear`), so the plot, the loads, the plot symbols and the additional weights work as before, and adds `side` (`left` or `right`). The motor loads go to `frontMotorLoad` for left and `rearMotorLoad` for right. The position on such a line may be a code of up to 12 letters, such as EXT, kept as printed. A pickup named front or rear still needs a number, and a `Rear left` pickup is still reported as not understood. `pickupName` and `pickupWord` in `src/engine/types.ts` say Left or Right for a pickup with a side and Front or Rear otherwise, and the rigging summary, the plot table, the cards, the Edit labels and the update list all use them. Such a table has no Angles column. The missing Angle column check is raised for a flown array of more than one row only when the rows do not all share one site, because with one site an angle loses nothing.

Group nesting is not printed, only a number. A group numbered 1 starts a deeper level, and a group numbered n replaces the group numbered n minus 1 at the same level. This reproduces the nesting in the samples. If the numbering ever fails to follow that rule, the parser reports a problem and the group names may be wrong.

## Checks on what was read

Two levels of problem come back with the report.

An error means the figures cannot be relied on: no text, not a Soundvision report, or units other than kilograms and metres.

A check means something looks wrong and should be compared with the PDF: a line the parser did not understand, an unreadable cell, a motor count that does not match the pickups, enclosures out of order, or a fixation count that does not match the fixation positions found. A flown or stacked array with no Position line is also flagged.

For flown arrays the parser compares figures the PDF prints against each other. Each site angle should equal the one above minus its angle, and the first and last site angles should match the top and bottom site. Every row except the first needs an angle, unless its site is the same as the one above (a rigid SB18 block in a hang prints no angle). Where the type changes and the site does not move, the angle is not subtracted, as an SB18 block above KARA II is printed. A table that has lost its Angle column gets one check about the column. Heights are not compared, because with large splays the front edges of enclosures do not meet.

Stacked arrays follow different rules, so only their numbering is checked. A ground stack can be laid out in columns, labelled `C1 #1`, or in rows, labelled `R2 #1` and `R1 #1`. The parser keeps each label as printed, in the `column` or the `row` of the enclosure. It checks that the numbers inside each column or row run from `#1` in order, that the columns or rows are numbered from 1 with none missing, and that labelled and plain rows, or columns and rows, are not mixed.

## Tests

Vitest runs everything next to the code (`*.test.ts` and `*.test.tsx`), and Playwright runs `e2e/`. Both are part of CI. There is no fixed count to quote, because the suite grows with each change. Read the runner's summary instead.

Expected values in `src/engine/parse.test.ts` were read by hand from the sample PDFs. Do not edit an expected value to make a test pass. Raise it instead.

The property tests draw 300 random reports in the Soundvision layout, with page breaks in random places, and require that they read back exactly with no problems. Other tests cover empty and non-report PDFs, pounds and feet, unreadable cells, unknown lines, shuffled input and garbage.

The sample PDFs carry real venue and author names, so they are listed in `.gitignore`. The committed fixtures replace those names. When the PDFs are present in `reference/`, extra tests check that pdf.js still produces exactly the committed fixtures. Without them those tests skip, which is what happens in CI.

Unit tests render an array card with `startEditing` so the Edit pop-out is open. In e2e, `e2e/helpers.ts` has `editCard(card, fn)` for the Edit pop-out, `inSettings` and `inVenue` for those boxes, and `openMenu(page)`. On a phone (40 rem and under) the header buttons sit in a menu that closes after each choice, so call `openMenu(page)` before every menu click. `openSettings` already does.

`layoutRiggingPage` (the PDF) and `PrintSheet.tsx` with `print.css` (the print view) must agree on sizes. Every rigging table is 7 pt text in 10.5 pt rows.

## Panflex label

A fly sheet shows a label next to each enclosure: 70, 110, or 90 with On or Off. `panflexLabel` in `src/engine/panflex.ts` produces it. It is the one value the engine derives from the report's own figures, so the rule is written out there and tested against the owner's sample output.

The two Panflex figures are added together. When they differ, the wider side is On if it points towards the stage centre and Off if it points away, seen from the box. In the samples the first figure points towards negative X and the second towards positive X, so the answer depends on which side of X = 0 the array sits. Left-hand arrays match the sample output. Right-hand arrays follow by mirroring and are not yet checked against a reference.

## Inputs on top of the report

The PDF does not hold the show name, venue, system engineer, company, Z-axis zero or a ground offset, so the interface asks for them. The offset can be set for every array and overridden per array. Heights on the sheet are the report's heights minus the offset, rounded to 0.01 m. An array's Position Z is its top height and its Bottom elevation is its bottom height. If an offset is not a number, the heights are hidden and the field says why. Nothing is ever shown as 0 because it was missing.

## Mirrored arrays

When two arrays are exact left-right copies, the fly sheet shows the first one and names the other on its card. `findMirrors` in `src/engine/symmetry.ts` decides. The test is strict: group, configuration, bumper, motors, weights, heights, sites, every enclosure row and every warning must match. X and azimuth must be negated, pickup X must be negated, and the two Panflex figures must be swapped. A difference of 0.01 in any figure means no pairing. An array on the centre line is never paired. Azimuths pair when they add up to 0 modulo 360 (within 1e-9), so 180 and 180 pair, and so do 180 and -180. In the group names a leading `YZ Sym of ` or `XZ Sym of `, repeated if need be, is ignored on each side (`sameGroups`), for both left-right and front-back pairs, and each card keeps its own names. A difference in configuration text still means no pairing.

Only the report decides, so nothing the person typed (title, note, ground offset, patch, carts) splits a pair. Pickups with a side pair by side: the left pickup of one array mirrors the right pickup of the other (and their loads swap with them), and a typed plot symbol or additional weight is taken from the opposite side for the mirror image that a card stands for. Front to back, a pickup keeps its side.

Mirrors can also run front to back. `isMirror(a, b, 'frontBack')` negates Y instead of X, requires the two azimuths to add up to 180 modulo 360 (within 1e-9), and keeps X, Z, every site angle and every enclosure row the same. It is stricter on purpose. It never pairs an array whose Y is 0, an array that has fixations, or two arrays whose Panflex figures differ on any row, because nobody has yet seen how the report names the fixations or the Panflex sides of such a pair. `findMirrors` makes two passes, left-right first over every array and then front-back over the arrays still free, so each array is in at most one pair and a report with only left-right mirrors gives the pairs it always did. Samples A and B give the same pairs as before. Sample E also gives two front-back pairs, the two centre hangs with azimuth 0 and 180 and the subs KS28 1 and KS28 2, and a test records them.

Fixations are part of the strict test: a pair needs the same count, and the fixations of one array, with the side letters swapped (Fr with Fl, Rr with Rl) and X negated, must equal those of the other as sorted lists, so a repeated name is matched one to one.

A card that stands for a pair carries one small plain line under the title, `Also mirrored with: ` and the name of the other array, with no box so it cannot be mistaken for a warning. The wording is the same for both kinds. It is the same on screen, on the printed pocket card, in the PDF and in the image (`mirrorNote` in `card-content.ts`). A line above the cards, with a Show them button, and a tick in Settings show the mirrored arrays as well.

Pairing ignores everything typed, so a pair still collapses when the two arrays have different titles, notes, offsets, patches or carts. The shown card prints its own title, note, patch and carts, and the hidden partner's stay in the file and are not printed, with no notice. With the mirrors shown each card shows its own. The shown card uses its own typed ground offset, else the one typed on its partner (`effectiveOffset` with the mirror index), else the one for every array. The partner's offset never overrides a typed own one.

The rigging summary lists every pickup and every fixation position of the arrays chosen for printing and of the mirrors their cards stand for, because mirrored arrays hang from different points and stand on different ones. The one on screen lists every array.

## Saved files

A saved file is JSON in the format `arraysheet/27` (`FORMAT_VERSION` in `src/schema/array-file.ts`). It holds:

- the report as read from the PDF (not the PDF), with the tuning of each array inside it, and the problems found
- the show details, including the label prefixes, the grid size, the cloud link and the logo
- for each array, by position in the report: one ground offset, print choice, card title, note, deleted choice, pair of pickup symbols, pair of additional weights, pickup to max depth, cable patch, cart choice and rigging plot choice
- whether the plot prints, and whether it shows the Position dots and the outlines
- the table of cart sizes and the value written for each of the four plot symbols
- the venue underlay (or null), the auto cable picks, the custom points and the cable bridges
- the status, the revision, the name and date typed for Approved by, the name of the PDF and the time it was saved

The schema is `src/schema/array-file.ts`.

Every opened file is treated as untrusted. In order, it must pass the size limit (8 MB), parse as JSON, say it is an `arraysheet` file, be no newer than this version, and pass the schema. The schema also caps the number of arrays, enclosures, pickups, fixations and warnings, and the length of text, a fixation name included (see Limits). Anything wrong stops the open with a plain-English message that names the field. Nothing is partly opened.

### The format steps

Each version has a migration to the next in `src/files/migrations.ts`. There are twenty-six steps, from version 1 to version 27. A step that changes nothing in an older file still exists, because it makes an older copy of the app refuse the newer version rather than open it and drop what it does not know.

- Version 2 added the print choices. A version 1 file printed every array, so the step chooses every array for printing.
- Version 3 added the venue. The step gives an older file an empty venue.
- Version 4 added the optional column of an enclosure row, and version 5 the optional fixations of an array. Neither changes an older file, so their steps only move the number on.
- Version 6 added the origin note (P0) that the rigging plot prints and the side labels choice. The step gives an older file a blank note and turns the side labels on.
- Version 7 added a card title and a note for each array, the list of deleted arrays, and the notes and date of the show. The step gives every array a blank title and note, and the job blank notes and a blank date.
- Version 8 added the plot symbol of each pickup, a front and a rear choice per array. The step gives every array the one ton circle, which is what the plot drew before.
- Version 9 added the venue underlay of the rigging plot. The step gives an older file none.
- Version 10 added the cable patch, a feeder and a way for each enclosure row. The step gives every array one blank pair for each enclosure.
- Version 11 added the carts: a table of the boxes per cart for each type of enclosure, and for each array whether its carts were cut by hand and where. The step gives an older file the sizes version 11 started with (K2 4, KARA II 3, KARA 3) and every array automatic. A later default (K1 4 was added) does not change an upgraded file.
- Version 12 added the optional row of an enclosure row, for a ground stack laid out in rows (`R2 #1`). The step only moves the number on.
- Version 13 added the choice of which arrays are on the rigging plot (`plot`) and whether the plot prints (`print_plot`). The step puts every array on the plot and turns printing on.
- Version 14 moved the value written for a plot symbol (such as `1 t`) from the single pickup to the job: one value for each of the four shapes (`symbol_values`). The step gives every older file the usual values and drops the text a version 13 file could hold on a single pickup. That text is lost. The pickups keep their shapes.
- Version 15 added the choices to show the Position dots and the array outlines (`show_position` and `show_outlines`). The step turns both on.
- Version 16 added the additional weight of a pickup (`extra_weight`, one front and rear pair of text weights for each array). The step gives every array a blank pair.
- Version 17 added the tuning of each array, which sits inside the report (`tuning` on each source). Nothing in an older file changes, because an older file has no tuning and the app says so. The step only moves the number on.
- Version 18 added the grid size of the rigging plot (`grid_m`, in metres, 1 to 100). The step gives every older file 10, the grid the plot drew before.
- Version 19 added the pickup to max depth (`max_depth_m`, one text for each array, blank or metres above 0 up to 20 with 2 decimals, in `src/engine/depth.ts`). Soundvision shows it but the report does not carry it, so it is typed in the array's Edit pop-out. The step gives every older file a blank for each array.
- Version 20 added the cloud link (`job.cloud_url`, see Printing). The step gives an older file a blank.
- Version 21 added the side of a pickup (`side`, left or right) and let a pickup position be a code such as EXT instead of a number, both inside the report and both optional. The step only moves the number on.
- Version 22 added the auto cable picks and custom points of the rigging plot (`cable_picks` and `custom_points`, see Choosing what to print). The step gives an older file none of either.
- Version 23 added the custom logo (`job.logo`, blank or a PNG data address of at most 600 by 240 pixels and 200,000 characters, in `src/files/logo.ts`). The step gives an older file a blank. The installed app also keeps the last 8 logos chosen in localStorage (`src/files/logo-history.ts`). A page open in a browser tab keeps none. The logo is drawn at the right of each pocket panel header, at the top right of a card image and at the top of each plot page. It is not in the DXF, on the rigging summary or on the tuning sheet.
- Version 24 added the Y offset of the venue (`offset_y`). The step gives a venue none, which draws it where it was.
- Version 25 added the cable bridges (`cable_bridges`, see Choosing what to print). The step gives an older file none.
- Version 26 added the label prefixes of the job (`job.prefix_pa`, `prefix_cp`, `prefix_cb` and `prefix_custom`, 1 to 4 letters or digits, PA, CP, CB and C to start with) and the Z height of a custom point (`custom_points[].z`, blank for none). It also cut the pickups of a cable bridge to their additional weights alone, because the name of a pickup is now the prefix and its number. The step from 25 adds the four prefixes, adds a blank Z to each custom point and drops the typed names.
- Version 27 added `approved_by` (at most 60 characters, one line) and `approved_on` (a real date as YYYY-MM-DD, or blank) beside the status. They are typed by the person who made the sheet, never checked, and not a rigging approval. The step gives an older file both blank.

In every case an older copy of the app would have dropped the new data when it saved, so it refuses the new version. A date that is not a real date is left blank with a notice on opening, as the show date is, and a new revision starts without either. Every output takes the approval line from `approvalOf` in `src/files/approval.ts`. It is blank on a Draft whatever is typed, and says it on Issued, Approved and Superseded (a superseded file keeps it as the record of who approved it then). The typed values stay in the file and in the boxes.

### Writing and mending

The file is never saved unless it would open again: `serialiseDoc` checks it against the schema and refuses with a plain message, and an import from a PDF is refused the same way when the report holds more than the schema allows. Every text in the file is one line with no control character, through one `text()` helper of the schema, except the notes, which keep their line breaks. The app writes a control character typed into a one line box as a space.

A file of an older version was written under looser rules, so `mendOlderFile` (`src/files/older-files.ts`) brings it up to the present ones before the checks, locked files included. Control characters in one line text become spaces, the report text and the problems go through `capReportText`, a cloud link that `isCloudUrl` refuses is left blank, and the names typed for cable bridge pickups, which version 26 no longer keeps, are counted. Each kind of change is said in the notice shown after opening (`OpenedFile.warning`, with the show date note). A file of the present version is never mended: it is held to the strict rules as it is. A file from a newer version is refused, not opened and silently trimmed.

Because the file holds the report as read, it reopens exactly as saved, whatever the PDF reader does later.

## Limits

The limits are in `src/files/limits.ts` and the engine file each belongs to, and the schema enforces them on a saved file.

| What | Limit |
|---|---|
| PDF | 30 MB, 400 pages |
| Saved file | 8 MB |
| Arrays in a report | 500 |
| Enclosures, pickups, fixations, warnings for an array | 200, 8, 16, 50 |
| Problems listed | 2000 |
| Any report text | 2000 characters |
| Card title, card note, show notes, Origin (P0), cloud link | 60, 300, 500, 100, 100 characters |
| Approved by | 60 characters |
| Symbol value, label prefix | 12, 4 characters |
| Additional weight | 100000 kg, 2 decimals |
| Pickup to max depth | above 0, up to 20 m, 2 decimals |
| Grid size | 1 to 100 m |
| Cart size, types in the table | 1 to 24, 100 |
| Auto cable picks, custom points, cable bridges | 40, 60, 20 |
| Pickups on a bridge | 2 to 50 |
| Custom point name, notes, coordinate | 16 characters, 60 characters, 9999 m |
| Venue | 60,000 lines, 300 layers, 8 MB |
| Logo | 600 by 240 pixels, 200,000 characters |

## Status, revision and the lock

Status is Draft, Issued, Approved or Superseded. The revision is blank for the first issue, then A, B, C, through Z, then AA. `nextRevision` does the counting.

A file opened as approved or superseded is read-only, and so is a file that has just been saved as one. Choosing Approved on a draft does not lock it, so it can still be saved. Create new revision starts a draft with the next letter, no file name, and a blank Approved by name and date, so it saves under a new name such as `2026-11-15 - Show name - Venue (Rev B 2026-11-20).arraysheet.json` (`fileTitle` and `suggestedFileName` in `src/files/file-name.ts`, and the date in the brackets is the day of saving, from `localDateText`). The old file is never changed. Setting the old one to Superseded is left to the person.

## Update from PDF

With a file open, Update from PDF reads a newer PDF and compares it with the saved report (`src/engine/compare.ts`). Arrays are matched by name. The comparison lists every difference in the arrays, the enclosure rows, the pickups, the weights and the warnings, plus the Soundvision version, date and project name. If nothing differs, the app says so. If something does, the person chooses Update from new PDF or Keep as saved. A PDF that reads with an error is refused and the file stays as it was.

After an update, ground offsets, print choices, titles, notes and pickup depths stay with the array of the same name (`updatedDoc` in `src/files/doc.ts`). Plot symbols follow `trackMarkers`, additional weights follow `trackExtras`, cable patches follow `trackPatches`, hand cut carts follow `trackCarts` (kept while the array of the same name has the same enclosures in the same order, otherwise back to automatic and listed), and auto cable pick lines follow `trackCablePicks`. The table of cart sizes, the venue underlay, the custom points, the cable bridges and the show details are untouched. The file counts as having unsaved changes. A deleted array that is in the new PDF comes back with the new data, because `deleted` is cleared and the comparison lists it once as restored instead of figure by figure, with its cable patch kept. One that is not in the new PDF is dropped with its choices.

## Titles and notes

`titles` and `notes` are lists in the file with one entry per array, by position in the report, like `offsets`. A blank title means the report name. `displayName` gives the name shown, and `sheetModel` puts it into `sources`, so every output uses it. `SheetEntry` keeps the report name (`reportName`), whether it is renamed, and the note. `cardContent` turns those into `reportNameNote` (`Soundvision name: <name>`, only when renamed) and `note`. Update from PDF matches by report name, so a title and a note stay with the array. The compare dialog names a renamed array as `<report name> (shown as <title>)`.

The note is drawn by `noteLines` in `array-image.ts` for the PDF and the image, and as a `pc-note` paragraph in the print view, which keeps line breaks with `white-space: pre-line`. The bold word Note runs into the first line. The note is plain text, up to 300 characters, and a title is one line of up to 60. The file refuses control characters, and the boxes drop them as they are typed.

Every array card keeps these typed fields (title, note, plot symbols, additional weight, pickup to max depth and ground offset) in an Edit pop-out behind a pencil button.

## Deleting arrays

Delete sets `deleted[i]` and leaves `report.sources` as read. Everything else is stored by position in the report (offsets, print choices, titles, notes), so removing an entry would shift them all, and the file would no longer be the report as read. Nothing is added to the file by a delete, so repeated deleting and restoring does not grow it. `sheetModel` is the one place that reads the arrays: it returns `sources` (all arrays at the same positions, each with the title shown in place of its name), `live` (the positions not deleted) and `deletedList`. Cards, printing, the PDF, the plot, the DXF and the rigging tables read those, never the report directly, and `deleted-output.test.ts` checks that a deleted or renamed array's old name appears in none of them. Mirror pairing runs over the live arrays only (`findMirrors(sources, skip)`). A pair collapses on the report figures alone, so a note on the array that is not shown prints only when the mirrors are shown too.

Undo is a stack of positions kept by `App` for the session. It is never saved and is cleared on open, new, Update from PDF and Restore, while the deleted choices themselves are saved, so a reopened file offers Restore but not Undo. A read-only file cannot delete, undo or restore. `visibleProblems` hides the checks that name only deleted arrays, in the problems panel and in the page count of checks. Errors always stay. It also hides a negative load check when Soundvision prints its own warning on that array, which the card shows, and a missing Angle column check that the parser would no longer raise, which files saved by earlier copies still hold. The saved file keeps the checks as they were found.

## Three layers of saving

1. Every browser: a file input to open and a download to save.
2. Chrome and Edge on a computer, found by feature and never by browser name: the File System Access API. `src/files/fs-access.ts` holds the pickers, `src/files/save-flow.ts` decides what Save and Save As do, and `src/files/recent.ts` keeps file handles in IndexedDB for the Recent list. Permission is asked for again when a file is reused.
3. Autosave to IndexedDB, described below.

`saveText` takes a request and returns what happened: cancelled, denied, saved to a handle, or downloaded. Save writes back to the handle when there is one and asks where when there is not. Save As always asks. Nothing is reported as saved unless the write succeeded. Anything typed while a picker was open stays unsaved, because only the text that was written counts as saved. Create new revision forgets the handle, so Save asks where and the original file is never touched.

The Playwright tests cannot drive a native picker, so they replace the two picker functions with ones that return real handles from the browser's private file system. Everything after the picker is the real code.

## Install, offline and updates

`vite-plugin-pwa` builds the manifest and precaches the app with Workbox, using a custom service worker in `src/sw.ts` (strategy `injectManifest`). The precache includes the PDF reader's worker, so a PDF opens with no network. The icons in `public/` are rendered from `favicon.svg` by `npm run icons` and committed, so builds need no browser.

The service worker waits. A new version is used only after the person presses Reload in the update prompt (`src/ui/UpdatePrompt.tsx`), and the prompt mentions that unsaved changes are kept by autosave. The app checks for a new version every hour while it is open.

## File handler and share target

The manifest registers the app as a handler for `.json` files, so a saved file opens on double-click in the installed app (Chrome and Edge on a computer). It does not register for PDFs, because the app should not take over every PDF on the computer. `src/files/launch.ts` receives the file through `launchQueue`.

The manifest also declares a share target. On Android a saved file or a Soundvision PDF can be shared into the app. The service worker receives the POST, keeps the file in a cache, and sends the app to `?shared=1`, where `src/files/share-target.ts` takes it out and opens it. Playwright tests simulate the Android POST with `fetch`, because the app's strict CSP blocks form submissions.

The service worker limits what it takes in.

- It refuses a share whose `content-length` is above the largest file plus `SHARE_FORM_OVERHEAD_BYTES` (64 KB) when the browser states one. A service worker does not always get one.
- So the body is also read in pieces and counted (`readBounded`), and dropped once it passes that limit, before the form is read.
- It keeps the file name in a header cut to `SHARE_NAME_MAX` (200) characters (`shareNameToHeader`, with a fallback for a name that cannot be sent).
- It answers `failed` for anything unexpected, so the person sees a plain message.
- It does not check the referrer or `Sec-Fetch-Site`, as that was not tested against the real share sheet.

A shared or launched file never replaces unsaved work or a restored copy without a confirm.

## Hardening

Text from outside is cut before any pattern sees it. Report text is cut at import (`src/engine/report-text.ts`: every item and line in `parse.ts`, then document fields, groups, enclosure types, warnings and problems), and the schemas hold the same limits. Venue labels are cut to 200 characters and a venue line over 2000 is counted as bad. File names are cut before their patterns run. The tests in `src/engine/hostile-text.test.ts` give each reader 100,000 dots and 80,000 spaces. A link in the PDF (the cloud link) must pass `isCloudUrl`, which refuses spaces, brackets, quotes and anything outside printable ASCII, and `linkTarget` percent-encodes backslash and parentheses. DXF text doubles a `%`, as DXF reads `%%` as a code, and writes characters above U+FFFF as `?`.

## Autosave

While there are unsaved changes, a copy is written to IndexedDB (through idb-keyval) about a second after each edit. On the next visit the app offers to restore it. The offer says it is a safety net and not a save. The copy is checked like any opened file. One that cannot be read is kept, and the app says so, rather than being thrown away. A copy is written only if the document would validate, and the reason is shown when it is not. A show date that is not a real one does not fail it: the date is left blank and the app says so after Restore. Saving, starting again, opening another file or declining the offer removes it. If the browser refuses IndexedDB (a private window, or no room for a big venue), saving to a file still works, and the header says so, next to the unsaved changes note, so nobody relies on a copy that was not kept.

The `beforeunload` warning also fires while there are unsaved changes.

## Typed numbers

`readTyped` in `src/engine/typed-number.ts` is the one reader of a figure that is typed or pasted. A comma is a decimal point, the minus sign is a hyphen, and the unit of the box (kg, m or degrees) may follow the figure and is taken off. A unit with no figure before it is left whole, so it is refused and never read as a blank or a nought. A text with more than one point or comma is left alone and so refused.

The boxes built on `TypedInput` (`src/ui/TypedInput.tsx`) are the additional weight and the Pickup to max depth in the card's Edit box, the weights, coordinates, length, azimuth and width of the cable pick, custom point and cable bridge pop-outs, and the Y offset of the venue. Each passes the `isTyping` function of its engine file, and the box says what it refused. The Grid size box in Settings and `parseOffset` (the two ground offset boxes) read through `readTyped` too, but they are plain boxes that keep what is typed and show their own error. The cart size box takes digits only and does not read a comma.

Two cases are judged with care because a wrong figure must never be kept without a word. A figure with a thousands separator typed with a comma (1,250, `looksGrouped`) is refused and the box goes back to what it held before the keys now being typed, because the keys before it (1,2 then 1,25) had already been kept as small figures. No box takes three decimals. A unit still being typed (12.5 then k, then g, `figureBeforePartialUnit`) is shown as typed and judged when the box is left.

A saved file is read through the same parsers, so an older file can hold a ground offset that its version refused (1,5, 0.3m or 1 m) and that now reads as a figure. This is a known change of meaning: such a file, locked ones included, can open with other heights, and `parseOffset` in `src/engine/sheet.test.ts` documents it.

## Printing

`src/print/PrintSheet.tsx` renders the whole printed sheet off-screen at all times, so it can be measured, and `print.css` shows it only when printing. The editing screen is hidden in print. A draft is marked with DRAFT on every pocket panel, because a word across the whole A4 page would be cut up by the folds. The rigging page carries one.

Every card is laid out at a fixed width (half the page less padding), and its height comes from `layoutPocketCard` in `src/print/pdf-layout.ts`, the same function the PDF uses. The print view feeds it text widths measured on a canvas in the page font, and the PDF feeds it the widths of Helvetica, which match Arial. `planPages` in `src/print/layout.ts` then sorts them. A card no taller than a pocket panel (`CELL_H_MM`, 119.5 mm) stays in the panel at full size, four to a grid page. Any taller card goes in a long column (`LONG_H_MM`, 261.5 mm), two to a long page, and shrinks to fit down to 50%. A card that still does not fit at 50% has a long page to itself and is allowed to run on rather than be cut off. Long pages come first, then grid pages, each kind in report order, and the rigging summary page always comes last. The fold between two long columns is a single dashed vertical line at the 99 mm centre, drawn in the same dash, weight and grey as the grid page folds. In the print view it is the `::after` of `.as-long`, positioned absolutely so the columns keep their width and height. In the PDF it is `dashedCentre`. It is drawn even when the page holds one column.

A pickup is drawn where the report puts it (its X and Y). The report states nothing that relates a pickup to the array's box, so the box of an array with a pickup comes from a typed pickup to max depth (`pickupOutline` in `src/engine/plot.ts`): the rear edge lies that far behind the single or rear pickup along the array, and the front edge lies the report's depth in front of that. With no depth typed the array's `corners` are null: no box, no box in the DXF, the label stands by the Position dot, and the plot names the array in a line under it. An array with no pickup keeps the footprint from Position, as the middle of its front edge. The rigging tables carry no distance to the box. `plotArrays` draws every array except those missing a Position, size or azimuth. Only an array marked stacked is a stack, and any other, including one with no mounting stated, is drawn like an array with no pickup or with pickups.

The rigging page has a pickup table (`riggingRows`), headed Soundvision Array Pickup Points. Its first column Point carries the plot's PA number for each pickup (`pointLabelOf` in `plot-input.ts`, which takes the same plotted arrays and the same `numberPickups` result as `plotContent`, so the two cannot disagree. A pickup of an array off the plot gets a blank cell). Array and Pickup are the left aligned columns (`RIGGING_PICKUP_LEFT_COLUMNS`) and every other column is centred. When any printed array states fixations the page has a second table (`riggingFixations`) with the Z as the report prints it. Both tables use fixed column widths from `pdf-layout.ts` and one line per row. `clipRiggingCell` cuts the middle out of a name that does not fit its column and keeps both ends, by the same rule in both tables, in the print view and the PDF. The fixation table gives the Array column 80 mm so the report's own derived names fit.

`riggingSubtitle` builds the line under the heading (show, venue, Z-axis zero, with the status and approval) for the print view and the PDF alike. The print stylesheet sets the row line height to 1.2 so a rigging row is the height the PDF draws. Every rigging table has 7 pt text in a row 10.5 pt (14.0625 CSS pixels) high, the same as a pocket card, drawn by `layoutRiggingPage` and set in `print.css`. With report E (12 pickups and 32 fixations) the page is scaled to 0.956 to fit one sheet. With 13 pt rows it needed about 0.88. A unit test holds the PDF scale and an e2e test checks the print view row heights and scale. If a report ever needs the page scaled below about 0.9, the option is a second page for the fixations.

The job carries two more fields from format 7. `job.notes` is a note for the whole show, 500 characters at most, with line breaks kept and other control characters refused. `riggingNotes` in `pdf-layout.ts` trims it, and the print view and the PDF print it as a small Notes heading and a paragraph at the end of the rigging page content, after the tables and the provenance lines and above the small print and the QR code, and nowhere else. It is typed in `NotesPanel`, a panel with its own Notes heading below the rigging summary on screen, and the on-screen summary does not show it. The PDF wraps it with `showNoteLines`, which keeps each line break and blank line and wraps long lines, and the print view with `white-space: pre-line`. The print view measures the page, so the scale follows either way. With no notes nothing is drawn and the page does not change.

`job.showDate` is YYYY-MM-DD text from a date input, checked by `isShowDate` in `src/files/show-date.ts` (a real calendar date or blank). Save refuses anything else, and a file that already holds a bad date opens with it blank and a notice (`dropBadShowDate` in `array-file-io.ts`). The date is printed by `showDateText` as 23/10/2026. It goes first in the pocket panel's details line, after the venue in the card context line used by the PNG export, and after the venue in the rigging subtitle, which the plot page reuses. It is not the report's own Date line.

Format 20 added `job.cloud_url`, the address of the hosted PDF (`src/files/cloud-url.ts`: `isCloudUrl` accepts only http or https, no spaces, 100 characters at most. `cloudUrlOf` is what prints). `layoutRiggingPage` draws it under the notes from `input.cloud` and returns `links` (areas in points), which `renderPdf` turns into URI link annotations. The print view uses anchors. `docToFile` writes a blank when the typed text is not an address, because the schema refuses one. The rigging plot draws the same link at the foot of its side column (`PlotInput.cloud`, the QR squares as `segs`), and `firstPageRows` ends the first page's table early enough to leave room for it. The DXF does not hold it. A locked file cannot change it.

The rigging summary panel on screen (`RiggingSummary`) shows the same tables, with every array listed and no name cut, because the screen always shows every array. The print and the PDF list only the arrays chosen for printing, plus the mirrors their cards stand for.

Only the rigging page is still measured in the browser. While printing, its measuring copy is hidden, so a measurement then would read zero. The measuring code ignores a hidden container and keeps the height it already has. A Playwright test covers this. When the summary has too many rows for its one page, `PrintSheet` says so apart from an array that is too tall (`PrintOverflow`), and the banner names the rows.

Each pocket panel has a header (`panelHeader` in `src/print/panel-header.ts`) and a footer of its own, because folded to A6 it is all you hold. The header has the show and venue (or the Soundvision project if none was typed), the status, and the details that are filled in: show date, project, engineer and company. The approval (`approvalOf` in `src/files/approval.ts`, typed in Show details and kept in `Doc.approvedBy` and `approvedOn`) stands at the right of the details line, which is cut to the room it leaves. `clipApproval` cuts the name and keeps "Approved by" and the date whole, because a date cut off by an ellipsis would read as another date. The same line goes in the card image context, under the rigging summary heading, on the plot page, in the DXF notes, on the tuning sheet and under the show title on screen.

The Z-axis zero is not in the header. `zAxisZeroLine` gives it to the card (`CardContent.zAxisZero`, a line of its own in the screen card, the print view, the PDF and the image, wrapped in full) and to the tuning sheet, where it wraps over as many lines as it needs. A panel holds 20 enclosure rows with a mirror note, and 19 when a Z-axis zero is typed, because that line takes one of them (a test holds both). On the rigging summary the line under the heading wraps in the print view and the PDF with the same spacing. On the plot heading and in the DXF notes it is one line: the plot cuts the show and venue before the Z-axis zero (`clipSubtitle`), and the DXF notes wrap in full.

The panel footer is the footer text plus a credit line (`CREDIT_TEXT` in `footer.ts`), which the card image and the plot page carry too. A card with one pickup shows it in a Frame/Bar Hole row (`pickupFact`). Grid and long pages therefore have no page footer. Only the rigging page keeps one. The page planner takes the header and footer out of the height a card may use.

The footer is `printFooter`. It says which version, which Soundvision report, which file and when. A file that has changed since it was saved is marked. The last page carries the small print from `src/print/small-print.ts`. It is the approved wording of `DISCLAIMER.md`, and a test fails if the two differ by a word. Change them together, and only with the owner's approval. The Cable bridges paragraph is marked `bridgeOnly`, so the rigging summary prints it only when a bridge is listed (`smallPrintFor`), while `DISCLAIMER.md` keeps it as a standing paragraph.

The Playwright PDF tests check three things: the number of PDF pages, that every card sits inside its panel and every footer inside its page, and that the text is what the screen shows. PDF output is a Chromium feature, so those run on Chromium only.

## Content sources

Each output has one source of content. Change the source, never one output.

- `src/print/card-content.ts` feeds the print view, the PDF and the PNG of a card.
- `layoutPlotPages` in `src/print/plot-layout.ts` feeds the plot on screen, in print, in the PDF and in the DXF.
- `src/ui/tuning-rows.ts` feeds the tuning dialog and the tuning PDF and image.
- `riggingRows`, `riggingFixations`, `extraTableRows`, `weightTableRows`, `pointTableRows`, `bridgeTable` and `bridgeWeightTable` feed the rigging tables on screen, in print and in the PDF.
- `approvalOf`, `zAxisZeroLine` and `riggingSubtitle` feed the header lines.

`layoutRiggingPage` (the PDF) and `PrintSheet.tsx` with `print.css` (the print view) must agree on sizes. All rigging tables are 7 pt with 10.5 pt rows.

## The rigging plot

The plot is a plan view of the arrays the person has on the plot (`SheetModel.plottedSources`, see Choosing what to print below), drawn on a landscape A4 area and turned a quarter turn anticlockwise onto the portrait sheet, so it reads when the sheet is turned clockwise. It sits after the card pages and before the rigging summary, and a table longer than 24 points continues on further pages. A report with no drawable array, or none on the plot, has no plot page.

`src/engine/plot.ts` holds the geometry. `footprint` puts the middle of the front edge at Position and runs the box rearward by the depth, turned by the azimuth read as a compass bearing, clockwise from +Y. In samples A, C and E every pickup lies on the centre line of its box to within 0.02 m, and the front pickup lies forward of the rear one along the array axis, and a test locks both. That shows the azimuth direction agrees with the report's own figures, but the distance of the front pickup from the front edge is not yet checked against a real hung array. `numberPickups` numbers the pickups: arrays are grouped in rows by Position Y, highest first, a row being arrays within 1 m of the first one in it. Inside a row the highest X comes first, and a front pickup comes before the rear one of its array. An array with no Position, spatial dimensions or azimuth is left off and named under the plot. A stacked array uses the same footprint and carries no pickups, so it is not numbered. In sample E the fixation positions of every stack lie on the front and rear edges of its box, and a test locks that, which confirms Position is the front edge for stacks too.

`src/print/plot-layout.ts` is one pure function, `layoutPlotPages`, that returns drawing steps in millimetres (lines, circles and text with colour roles). `PlotSvg.tsx` draws them for the print view (rotated) and the on-screen preview, and `plot-pdf.ts` draws them with pdf-lib, so the three agree. The screen palette has red and green axes and a red Position dot. The print palette is black and grey. The scale is the largest standard ratio (1:50 to 1:2500) at which everything, the origin included, fits. A pickup symbol is 250 mm across at scale but never under 2 mm on paper. The Position dot is 0.55 mm in radius at 1:150 and shrinks with the scale to a floor of 0.3 mm (`dotRadiusMm`). A stack is a solid box with crossed corners (`stackBox`). Its Position is the same filled dot as any other array, in the plot and in the DXF, and the key has one Position entry.

The plot shows no heights: array labels are the name, the stated total weight and the spacing (an array with no pickups carries its name alone), and pickup labels are the number and the motor load, so the ground offset plays no part in it. The one figure the plot works out for an array is the spacing between its front and rear pickups, `planSpacing` in `src/engine/plot.ts`, the distance on the plan from X and Y only, rounded to 2 decimals. It is the last line of the array label, under the name and the Total line (each left out when there is nothing to show), and it is in the Spacing column on the front row. The line between the pickups carries no text. Array labels are placed in the best of nine fixed orders and six seeded shuffles, tried on copies, so the same report always gives the same drawing. Labels try the right of the marker first, then left, above and below, then further out with a thin leader line. The small print is `PLOT_SMALL_PRINT` in `small-print.ts`, locked by a test.

Known label clashes: labels keep clear of lines, markers, boxes and each other, but placement is greedy. In sample C, at 1:400, the six KS28 and four KARA II stacks stand in pairs a few millimetres from the origin lines, so several leaders there cross an origin line or a neighbour's label, and a test allows up to ten such leaders on C. Samples A and E have none, and a new clash on either fails a test.

`src/print/plot-dxf.ts` writes the plot as an R12 style ASCII DXF, with no library. Geometry comes from the engine at full size: millimetres, the report's X and Y times 1000, origin at 0,0, so the file does not depend on the plot scale. The labels, leaders and axis text come from `PlotPage.plan`, which `layoutPlotPages` fills on the first page with where it placed each line of text and each leader in paper millimetres, plus the paper millimetres per metre and the origin. The writer converts those back to real millimetres and sizes the text by the plot ratio, so the labels clash as little as on the page. Marker symbols are 250 mm across, not the paper minimum. Layers carry the line types (dashed, dash dot) and the header sets `$INSUNITS` 4 and `$MEASUREMENT` 1. Characters outside ASCII are written as `\U+XXXX`. The tests read the file back with a strict structural parser, because no DXF library is installed.

Pickup symbols live in `src/engine/markers.ts`: four shapes (`two`, `one`, `half`, `quarter`), the value written for each (`SymbolValues`, starting at 2 t, 1 t, 0.5 t and 0.25 t, at most 12 characters, a blank one falling back to the usual value through `symbolValue`), and `markerPrims`, the strokes of each shape centred on the pickup. The plot layout and the DXF writer both draw from those strokes, so the shapes agree everywhere. Every shape can always be picked, and the weight of the array is never checked. A symbol is always black. The values are job level: `Doc.symbolValues`, edited in the Symbols part of Settings (`SymbolRow` in `SettingsDialog.tsx`, with the shape drawn by `SymbolIcon`), saved as `symbol_values`, kept by Update from PDF and fixed on a read-only file. They show in the plot table's Symbol column, the key, the picker on each card and, as one line of notes, in the DXF, which has no label for single pickups.

The choice is a `MarkerPair` per array, front and rear, in `Doc.markers` and the `markers` list of the file. The default is the 1 ton circle. A read-only file keeps a choice in `Doc.markerOverride` for the session only, like the print choice, and Create new revision makes it real. A collapsed mirror image takes the symbols of the card that stands for it (`plotContent`). Update from PDF follows a symbol with `trackMarkers`: it stays when the array of the same name still has the same pickup, the front or rear one with the same position number, and otherwise goes back to the default and is listed in the comparison.

## Tuning sheet

The tuning sheet is an extra for the system tech, not part of the core sheet. The parser (`src/engine/parse.ts`) copies it as printed and calculates nothing. For each source it keeps `tuning` (`ArrayTuning` in `types.ts`): the whole `Autofilter` line, the frequency and gain of `LF Contour`, the zoom factor, the source's own delay and gain, and the groups it sits in that state a delay or a gain, outermost first. A group states them on the lines straight after its heading, and a source states its own in the acoustic section before its first `Enclosure` line. Everything after that line (the FIR and air compensation lines) is not read. Figures are kept as text, so `4.17` stays `4.17`. Anything odd, such as a figure that is not a number or has another unit, is left null and never raises a problem. The schema (`TuningSchema` in `src/schema/report.ts`) limits a figure to 20 characters and the Autofilter line to 120. A file saved before format 17 has no `tuning`, and Update from PDF lists one change, Tuning values, instead of every figure. When both reports have tuning, `compare.ts` lists Delay, Gain, Autofilter, LF Contour, Zoom factor and the group delays and gains like any other figure.

`src/ui/tuning-rows.ts` is the one content source: one row for each array that is not deleted, mirror images included, with the six columns Array, Delay, Gain, Autofilter, LF Contour and Zoom. `src/ui/TuningDialog.tsx` shows it from the Tuning button in the header, on the same `Dialog`, in a table that scrolls sideways with the first column fixed. It changes nothing in the file, so it opens the same on every status. `src/print/tuning-layout.ts` lays the same rows out as drawing steps. `tuning-pdf.ts` draws them on landscape A4 pages with pdf-lib, repeating the heading row on each page, and `tuning-image.ts` draws them on one canvas the way the card images are made. They are separate files from the main PDF, which never holds the table (`tuning-output.test.ts` checks it).

## Carts and Settings

`src/engine/carts.ts` holds the carts. A break at index `b` means a new cart starts at row `b`, counted from 0 in report order. `forcedBreaks` finds the breaks no one can remove: where the type, ignoring surrounding spaces, changes, or where the stack column does. `autoBreaks` cuts each run of one type in one column with the size for that type (`sizeFor` matches the type after trimming, ignoring case, so `KARA II` and `KARA` are separate rows). A run no longer than its size, or a type with no size, is left whole. A flown array, or one whose mounting is not stated, is cut from the top so the short cart is last. A stack is cut from the bottom so the short cart is first. `normaliseBreaks` makes any list safe (whole numbers inside the table, the forced ones added, sorted, once each), `toggleBreak` never removes a forced break, `groupsOf` gives the sizes (`[4, 4, 3, 3]`) and `cartShade` marks every other group from the top, the first white. A test holds a table of cases, including a mixed array, a stack, a stack in columns and an uncut type. The row of a stack laid out in rows does not force a break, only a change of type or of column does. A new file starts with sizes of 4 for K1 and K2 and 3 for KARA II and KARA (`defaultCartSizes`).

An automatic array stores nothing and is cut again from the sizes every time, so a change of sizes reaches every automatic card. A hand cut array stores its own list in `Doc.carts` (a key present means by hand). In the file, `carts` has one entry per array, `{ manual, breaks }`, and `cart_sizes` is the table. The schema refuses sizes that are not whole numbers from 1 to 24, a blank, repeated (ignoring case) or control character type, more than 100 sizes, breaks outside the table or not strictly rising, and breaks on an automatic array. A read-only file cannot change either. There is no session override, because an approved file must print what it says.

Shading is one flag per row in `CardContent.cartShade`, which the print view (`pc-cart` on every cell outside the Feeder and Way columns), the PDF (one `rect` of `#ebebeb` from the left edge to the first patch column, drawn before the row's text) and the PNG read, so row heights and page planning do not change. `#ebebeb` is neutral grey with printer luma 235, 20 below white and 7 above the header grey `#e4e4e4`. Black text on it is 17.6 to 1. On screen the same flag bands the row with `--band` (`#e8ebf0` Day, `#262b34` Night), a solid line starts each cart (`cart-start`), and each gap has a real button (`cart-break`, `aria-pressed`), always visible, never hover only. Where the type changes the gap has a fixed marker instead of a button.

A collapsed mirror pair shows the carts of the array it shows. The `hidden` entries of the sheet model carry only the name and the array they hide behind. Nothing tells the person that the partner's carts differ, and pairing does not look at carts.

`src/ui/SettingsDialog.tsx` is the Settings box, on the same `Dialog` as the other pop-ups (the browser's own `dialog`, so focus stays inside and Escape closes it). It holds the table of cart sizes (one field for each type in the live arrays in report order, then saved types the report does not have, marked as such), the side labels tick, the grid size, the label prefixes, the four symbol values, the logo, and the tick that shows the mirrored arrays.

The Origin (P0) note, the ground offset every array uses and the venue, auto cable picks, custom points and cable bridges buttons sit in the `plot-controls` row under the plot preview (`RiggingPlotPreview`), with Print rigging plot and Download DXF. The Venue button opens `src/ui/VenueDialog.tsx`, which wraps `VenuePanel` (import, replace, remove, the summary messages and the layer ticks) in the same `Dialog`. Its label comes from `venueButtonLabel` and reads Venue, or Venue: n of m layers on. It opens in a read-only file with every change switched off. The row wraps on a phone and is always shown, so the two fields can be typed before any array is on the plot. The fly sheet heading has a line with a Show them or Hide them button that does the same as the tick. The Include venue in the DXF tick stays beside Download DXF.

## The venue underlay

`src/engine/underlay.ts` reads the text SU4SV writes and keeps a plan of it. The file has comment lines that start `"; ` (the length unit must be `m`, and a file with no unit is refused), then blocks that start `"Label","<name>"` and list x, y, z points, ended by `";"`. The layer is the label without its trailing number (`Wall 01`, `Wall_002` and `Wall` all give `Wall`, and the number must follow a space or an underscore). A block of two points is one line, three or more is a closed outline, and a block of fewer than two points is skipped. Lines are rounded to whole centimetres, a line shorter than a centimetre is dropped, and a line seen twice, also the other way round, is kept once in each layer at the lowest height it has, so a wall seen from above is one line at the floor. Lines that do not parse are counted and mentioned, not fatal.

The height of a line is the average of its ends. The steps run from darkest to lightest over four equal parts of the range between the 2nd and the 98th percentile of all heights, so a few very tall things do not flatten the shading. A model with no spread in height is all in the darkest step. The limits are 60,000 lines after duplicates are removed (a roofed arena measured about 2,750), 300 layers and an 8 MB file. Over the limit the import is refused with a message that says to simplify the model in SketchUp.

In the saved file the venue is `underlay`: layers with a name, a hidden flag, and per layer a list of shades, each a step from 0 to 3 and its lines as one packed string. A line that starts where the last one ended is written as its vector, any other with a jump from the end of the last, in base 36 whole centimetres, so a line takes about ten characters and the largest real model saves in about 250 KB. A list of numbers would have taken a line for each in the pretty printed file. The schema unpacks every string to check it and counts the lines against the limit. Beside the layers is `offset_y`, the figure typed in metres to move the venue along Y, or blank. `placedLayers` adds it to every line on the way to the plot, so the preview, print, PDF and DXF agree and the stored lines are never rewritten.

`layoutPlotPages` takes the layers that are on as `venue` and draws them first, before the grid, as one `segs` step for each shade, cut to the plot frame with Liang-Barsky before any step is made, so a venue much bigger than the plot costs little. `extent`, which decides the scale, never sees the venue, and a test shows the page is identical with a huge venue apart from the added steps. The venue is not an obstacle for labels. The SVG draws a step as one path, and the PDF draws each line. The DXF writer adds every line of the shown layers at full size when asked, on layers named `VENUE_` and the layer name made safe (letters, digits, underscore, at most 31 characters, kept different), with the grey of the step as the colour of each line.

## Sharing

`src/files/share.ts` hands a file to `navigator.share`. The buttons appear only when `navigator.canShare` accepts a PDF. A browser refuses a share that comes too long after the tap, which a large PDF can cause, so the app then keeps the file and offers a Share button to tap again. Any other failure saves the file instead. A dismissed share sheet does nothing.

## Choosing what to print

Plot choices. Each array has an Include on rigging plot checkbox, saved as one true or false per array (`plot`), on to begin with. It is independent of Print this array: `sheetModel` builds `plottedSources` from the cards the same way it builds `printedSources`, so a card that stands for a mirror image carries its partner on or off with it, and a deleted array is never in it. `plotArrays` draws only those, so an array that is off is not drawn, not numbered, not in the table, the key or the label placement, not in the DXF, and not named in the not-drawn note, which is only for arrays that lack a position, a size or an azimuth. The scale and the extent come from the arrays that are on the plot and the origin. `SheetModel.hasPlot` says whether any array is on it.

Show position and Show outlines are two more view choices, saved as `show_position` and `show_outlines` and kept in `Doc.plotShow`. They only decide which steps `layoutPlotPages` emits. With Show position off the Position dots and the Position entry of the key are not drawn, and with Show outlines off the array boxes, the stack corner lines and their key entries are not drawn. The layout is otherwise the same, so the scale, the extent and the place of every label and pickup stay where they were, and the dots and boxes still count as obstacles for the labels. The DXF leaves out the POSITIONS circles and the array lines in the same way and keeps its layer table.

Print rigging plot is one more flag (`print_plot`, off by choice) and `SheetModel.printsPlot` is `hasPlot` and the choice together. `plotForPrint` uses it, so the print view, the PDF and the page count agree and the footer's Page n of N has no gap. The preview and the DXF use `plotContent`, so they stay when printing is off. On an approved or superseded file the choices are kept for the session in `plotOverride`, `plotPrintOverride` and `plotShowOverride`, like the print choice, and are never saved. Create new revision makes them real.

Auto cable picks and custom points. `src/engine/extra-points.ts` holds the rules. A label is the job's prefix (Settings, `Prefixes.cp` and `Prefixes.custom`) and a number, so the Auto cable picks box and the plot follow a changed prefix. An auto cable pick is saved as two lines and its own choices: each line is an array and which of its pickups it uses (`pair`, `front` or `rear`), or null for one not chosen, then the symbol, the weight as typed, the Mirror tick and the notes. A pair gives the line through both pickups. A single pickup gives the line through it along the array's azimuth, read as a compass bearing clockwise from +Y, which is how the array outlines read it. `extraPoints` takes the pickups numbered as the plot numbers them and returns every point in order, CP1, CP2 and so on, with a ticked Mirror taking the next number for the same point and its lines with X turned to minus X. Places are rounded to the centimetre. A pick whose lines are not both chosen, whose pickups are not on the plot, or whose lines are parallel has no place and says why.

A custom point is saved as typed text: a name of up to 16 characters, X and Y in metres with at most 2 decimals and no more than 9999 from the origin, a Z height in metres (blank for none, at most 2 decimals, `custom_points[].z`, drawn at that height in the DXF and shown in the plot table's Array column and the summary's Z column, and never a load), a symbol, a weight and notes of up to 60 characters, which fit the Notes column of the printed table. A blank name is labelled C1, C2 and so on, counting the blank ones only. A file holds at most 40 auto cable picks and 60 custom points. The weight follows the additional weight rules and is shown only: it is never added to a pickup load or to any total.

`plotContent` hands the points to `layoutPlotPages` as `extras`. The layout counts the placed ones in the extent, draws a faint dashed grey line from each pickup a pick uses to the pick, draws the symbol, labels it with its name and weight like a pickup, and adds a row for it to the plot's table after the pickups, with Auto cable pick or Custom point in the Array column and the weight in the Load column. `plotRowCount` gives the rows for `plotPageCount`, so the print view and the PDF agree on the pages. The key has an entry for the dashed lines when there are any. The DXF puts them on CABLE_PICKS, CUSTOM_POINTS and CABLE_PICK_LINES. The rigging summary has a table of its own, Auto cable picks and custom points, from `pointTableRows`: Point, Made from (such as PA1/PA2 with PA13/PA14, PA5 azimuth or Mirror of CP1), Symbol, Weight, X, Y and Notes, with the reason in Notes for a point that is not placed. Update from PDF follows each line with `trackCablePicks`, by array name and the same pickup position and side, as it does for the symbols. A line it cannot follow is cleared and listed in the changes to confirm, so the pick shows as not placed until a new line is chosen. Custom points are kept as they are.

Cable bridges. `src/engine/cable-bridges.ts` holds the rules. A bridge carries cable runs between array pickups and is typed, never read from the report. It is saved as text: the X and Y of its first end and a Z height, a length in metres (3 to start with, above 0 and up to 100), an azimuth in degrees (90 to start with, from -360 to 360, read as a compass bearing clockwise from +Y like an array's), a width (0.3 to start with, 0.2 to 5), a rise of the second end above the first (`z2`), a bridge and cable run weight, a symbol, the Mirror tick and from 2 to 50 pickups, each with an additional weight that includes the cable drop. A file holds at most 20 bridges. A blank azimuth, width, height or offset reads as its starting value, and a blank length or position leaves the bridge not placed.

A figure that is typed and wrong is never read as blank: the bridge is not placed and its reason says which figure to check (`bad position`, `bad length`, `bad azimuth`, `bad width`, `bad height` or `bad rise`, from `cableBridges`). The file keeps such a figure as typed (`savedFigure`), so it reopens as wrong. The schema takes any text of up to 12 characters with no control characters for those figures, and keeps the strict rule for the weights. Its messages name the fields as the box does (`BRIDGE_FIELD`).

The pickups always lie evenly between the ends, pickup k at k over n minus 1 of the length. The Add pickup button stops when the plan spacing would fall under 1 m (`maxPickups`, checked in whole hundredths of a metre), and with a blank or wrong length it allows the two ends only. `cableBridges` returns each bridge in order, a ticked Mirror adding its twin straight after it with X and the azimuth turned over, the prefix and the additional weights kept. Bridge letters run A, B, C by order. A pickup's label is the job's Cable bridges prefix (`cableBridges(list, prefix)`, from Settings) and its number, CB1, CB2 and so on, the numbers running in one series across the show, bridge by bridge. A mirror twin takes the next bridge letter and the next numbers. Prefixes are job wide (`src/engine/prefixes.ts`: `Prefixes`, `PREFIXES_DEFAULT`, `isValidPrefix`, `sharedPrefixes`), so a label can still repeat when two kinds share a prefix or a custom name is typed to match one. The box and Settings warn, without blocking (`repeatedLabels`, which ignores case). A bridge with no X and Y, no length or pickups under 1 m apart is not placed and says why. Z is geometry only: pickup height is the first height plus the share of the offset, the length along the bridge and the tilt follow from it, and none of it changes a load.

The one load the app works out for a bridge is the share of the bridge and cable weight at each pickup. `bridgeShares(n)` takes the bridge as a continuous beam with n supports at equal spans on rigid supports and solves the three-moment equations with the Thomas algorithm, for a load and a span of one. The interior moments satisfy M[i-1] + 4 M[i] + M[i+1] = -1/2 with no moment at the ends, a support's reaction is 1 plus the second difference of the moments (half a span plus the neighbouring moment at an end), and its share is the reaction over the number of spans. The shares add to 1 and read the same from either end: 1/2 and 1/2 for two, 3/16, 5/8 and 3/16 for three, 2/15, 11/30, 11/30 and 2/15 for four. A pickup's load is its share times the typed weight plus its additional weight, summed in whole hundredths with `sumKg` and printed in whole kilograms, so the printed loads need not add to the typed weight. With no bridge weight typed the loads are not stated. A bridge load is shown with a star and is never added to an array's load or total. It is a guide and a design aid, and the person checks it. The small print says so, and a sentence (`BRIDGE_GUIDE_SENTENCE`) says so on any page that carries a bridge.

`plotContent` hands `cableBridges` to `layoutPlotPages` as `bridges`. The layout counts the corners of the placed ones in the extent, draws a dark outline of four 0.3 mm solid lines (`BRIDGE_LINE_MM`, in ink, darker than the grey guide lines) centred on the line between the ends, a symbol and a label such as `CB1  84* kg` at each pickup, a label with the bridge letter (`Bridge B (mirror)` for a twin) and the tilt, and, for a tilt, the pickup it rises towards. The ends carry no numbers. The bridge weight is not drawn on the plot. Blank heights are shown as not typed, never as a number. A plot that cannot fit keeps only the bridges whose corners all lie in the frame. `placedBridgesOf` is that list, and the plot's table, `plotRowCount`, the key, the guide sentence and the DXF all use it, while `bridgesOffPage` names the rest beside the arrays that are left off, and in a DXF note.

The share, length, tilt and plan spacing are worked out from what is typed, so they carry a star, as the loads and positions do. Each pickup is a row of the plot's table, with the bridge in the Array column and the plan spacing in the last column, and `plotRowCount` counts them for `plotPageCount`. The key has an entry for the outline. The DXF puts the outlines on CABLE_BRIDGES and the symbols on CABLE_BRIDGE_PICKUPS at their real height in millimetres, the first end at its height and the second end at that plus the offset, and the labels stay at 0.

`bridgeTable` is the one source of the rigging summary's table, Cable bridges and pickups, for the screen, the print view and the PDF: Point, Bridge, Share, Additional (only when one is typed), Load, X, Y and Z, with a star on the loads and the positions. The "Cable bridges." paragraph of the small print is printed on the rigging summary only when a bridge is listed (`smallPrintFor`). A bridge table adds a footnote that its X, Y and Z are typed or worked out. `bridgeWeightTable` is the one source of the Bridge weights table, drawn straight under Array weights on the screen, in the print view and in the PDF: Bridge, Pickups, Bridge and cable run (kg), Additional (kg) and Total (kg), with the note `BRIDGE_WEIGHTS_NOTE` that a bridge weight is never added to an array. The plot carries no bridge weight.

The Cable bridges button counts the list `cableBridges` returns, so a bridge with Mirror ticked counts twice, as the plot and the table list it. Update from PDF keeps the bridges as they are, as they do not depend on an array. They are not a difference themselves: an unchanged report still says it matches the file and opens nothing. When the report does differ, `withBridgeChanges` adds one line, with how many bridges (a mirror counts) are kept as typed and to check them against the new report.

Additional weight. `src/engine/extra-weight.ts` holds the rules. A weight is typed text, blank or at most 6 whole digits and 2 decimals, not above 100000 kg. `parseExtra` reads it, `isTypingExtra` filters what can be typed, and the file stores it plainly (`canonicalExtra`), so `12.50` is saved as `12.5`. It is content like a note, so `withExtra` does nothing on a read-only file. `extraKgFor` in `sheet-model.ts` gives the weight of a pickup, and a mirror image that a card stands for takes the weight of that card, as it takes its symbol. All sums are made in whole hundredths of a kilogram (`sumKg`, `addKg`), so no figure prints with a tail such as 589.8000001.

`plotContent` adds the weight to a pickup's load and to its array's stated total, marks each such figure `typed` and sets `typedValues`, and the small print then ends with `TYPED_VALUES_SENTENCE` (the approved `PLOT_SMALL_PRINT` is never edited). The DXF notes carry the same sentence. A figure typed or changed in the app ends in a star (`TYPED_MARK`): the pickup load and array Total that include a weight, the weight and position of an auto cable pick or custom point, and the Additional and total columns of the summary. Everything else is the report's. The summary prints the same sentence and a note that X, Y and Z are as the report prints them, from `riggingFootnotes`. A pickup whose load the report does not state stays without one.

On the rigging summary the pickup table is unchanged: `riggingRows` carries the weight as `extra`, `extraTableRows` lists the pickups of arrays that have a weight (report load, weight, total), and `riggingWeights` with `weightTableRows` gives each array with a pickup its stated total weight as its own item, plus the typed sum and the pickup loads plus that sum when any weight is used. The screen, the print view and the PDF all build those rows from the same functions. Update from PDF follows a weight with `trackExtras`, by array name and pickup position, like a plot symbol.

A weight typed on a card also lands on the mirror image it stands for, so the screen says so. The Edit box hints it (`coversMirror`, "Also applies to the mirrored array: <name>"), `extraFromFor` in `sheet-model.ts` names the card an array takes its weight from, and `riggingRows` and `riggingWeights` carry it as `extraFrom`. The two tables mark that array with `(mirror)` (`MIRROR_WEIGHT_MARK`, `weightArrayName`). `mirrorWeightNotes` gives one fixed sentence (`MIRROR_WEIGHT_SENTENCE`, however many arrays have the mark, so the small print never grows), printed under the tables (`riggingFootnotes`) and in the small print of the plot and the DXF notes (`PlotInput.mirrorWeights`). The sums are unchanged.

Each array has a Print this array checkbox. The choices are saved in the file as one true or false per array (`print`). Unticked arrays leave the print sheet and the image export, and the rigging page lists only the pickups and fixations of the printed arrays. A card that stands for a mirror image carries that mirror's pickups and fixations with it. With the mirrored arrays shown, each array is chosen on its own. The screen always shows every array.

Print rigging plot and summary and Download rigging plot PDF sit under the rigging plot. `onPrintPlot` in `App.tsx` sets `cardsOff` for the length of the print window (it clears on `afterprint`) and is not saved in the file, so the file format did not change. `cardsOff` is the third argument of `sheetModel`. The model then carries `printedCards`, which is empty when the choice is on, and `PrintSheet` and `renderPdf` both read the cards from it, so the print view and the PDF cannot disagree. `printedSources` is unchanged, so the rigging page still lists the arrays chosen for printing, and the plot follows Print rigging plot as before. `onDownloadPdf(true)` builds the same cards-off model and saves it as `<name> - Rigging plot.pdf`. Download Images ignores the choice. Save image on the plot serialises the plot SVGs on screen and paints them on a canvas (`src/print/plot-image.ts`), one page under the other.

An approved or superseded file cannot change, but it can still be printed in part. Its choices are held for the session only (`printOverride` in `src/files/doc.ts`), are never saved and do not count as a change. Create new revision starts from the choices in force. Update from PDF keeps a choice with the array of the same name. Print is off while no array is ticked.

## The one-click PDF

Download PDF builds the same sheet as the print view without opening the print window. `src/print/pdf-layout.ts` lays out one pocket card and the rigging page as drawing steps in points, and is pure, so it has ordinary unit tests. `src/print/pdf-export.ts` draws those steps with `pdf-lib` on A4 pages: long pages first (one or two full-height panels with a dashed centre fold line), then four panels to a page with dashed fold lines, a header and footer on every panel, a DRAFT word on every panel of a draft, and the rigging page with the QR code and the small print last.

The page planner (`planPages`) and the card height (`layoutPocketCard`) are the same ones the print view uses, so both outputs plan every array from the same number. The only input that differs is the text width, which is measured on a canvas in the browser and read from Helvetica in the PDF. Those two agree for ordinary text, but a line that wraps differently in the two could still move a card by one line, and an array that lands within one line of the 119.5 mm limit could in principle be placed differently. The tests do not find such a case in the sample reports.

On the rigging summary every table, on screen, in the print view and in the PDF, keeps its first text columns left aligned (Array and Pickup, or Array and Fixation, or Array alone in the weights table) and centres every other column, header and cells, in the middle of its column.

Text uses the PDF's built-in Helvetica, so nothing is fetched or embedded. Helvetica holds Western European characters only. Anything else, such as Greek or Japanese in a show name, is replaced with a question mark so the file can still be made.

`pdf-lib` is MIT licensed and has no network code. It is loaded only when the button is pressed, so it adds nothing to the first load. The tests build the PDF and read it back with the app's own PDF reader.

## Card size

A pocket panel has 119.5 mm for a card once its padding, header and footer are taken out. That holds 20 enclosure rows for a card that also has a mirror note and a motor load line, and 19 when the card also has a Z-axis zero line. A card without a mirror note has room for one or two rows more. Long warnings, extra motor lines, a long frame name that wraps onto a second line and a long title or group each take a line and can cost a row or two. Pocket cards always print at full size. A taller card goes in a long column with 261.5 mm, which holds about 54 rows at full size. The half-size limit of 50% is a backstop that holds about 120 rows, and no real array comes near it.

The card height in `pdf-layout.ts` reproduces the print stylesheet as Chromium lays it out: a fact row and a table row are each 14.0625 CSS pixels, a border of 0.25 or 0.4 mm is one pixel, and the title line height is 1.15. An end-to-end test measures the table rows and compares the height of every rendered card in the sample report with the height the page was planned from, to within 0.5 mm. Tests cover 12, 20, 21, 22 and 24 rows in both outputs, and a separate test checks that the warning banner appears for an array of 140 rows. That test checks the banner only, not the layout of such a card.

## Cable patch

Each enclosure row of each array that has rows has a Feeder and a Way, each one digit (1 to 9 and 0, listed in that order) or blank. It is notes only. Nothing counts feeders or ways, checks them, or works out a length or a load, and nothing in the rigging summary, the rigging plot or the DXF reads it. `src/engine/patch.ts` holds the digits, the colours, `fitPatch` and `trackPatches`.

The file has a `patch` list with one list per array and one `{ feeder, way }` per enclosure of that array, each value a single digit character or an empty string. The schema refuses a list of the wrong length and any value that is not one digit or blank. In a document, `Doc.patches` holds the arrays that have something set, by position in the report, like `markers`. `patchOf` pads to the enclosure count and `withPatch` sets one field. Delete and restore only change `deleted`, so the patch stays with the array.

A read-only file (approved or superseded) cannot change its patch. The dropdowns are switched off and `withPatch` returns the document as it was. This differs from the plot symbols and the print choice, which can still be changed for the session on a read-only file. Create new revision makes the file editable again.

Update from PDF keeps an array's patch row for row when the array of the same name has the same number of enclosures. When the number differs the rows cannot be matched, so that array's patch is cleared and listed in the comparison as `Cable patch`, with the number of rows that were set and the new number of enclosures. An array with no patch set is never listed.

The feeder and way columns are the last two columns of the enclosure table, on the printed card, the PDF, the image and the screen card: `#` (or `Col #` for a stack in columns, or `Row #` for a stack in rows), Type, Panflex when the report has it, Angle when it has that, then Feeder and Way. The per enclosure site angle is not on the cards, so the table has no Site column. The array's own top and bottom site stay in the facts above it, and the rigging summary, Compare and the saved file are unchanged.

The columns always print. A blank cell is drawn as an empty box with a thin black outline, the size of a chip and white, so it can be filled in with a pencil, and the screen dropdown keeps its own border. `cardContent` supplies the digits, and an empty cell is a blank string and never a dash, because a dash means the report does not state the value. `patchChip` returns the empty box for it. `CARD_TABLE_WIDTHS_MM` in `card-content.ts` is the one map of column widths on the 93 mm card (`#` 6, `Col #` 12, Panflex 13, Angle 11, Feeder 12, Way 9, all in mm), and Type takes the rest, 36 mm at the narrowest. The print view lays the table out with a `colgroup` and a fixed table layout from that map, the PDF uses the same numbers, and the image scales them to its width. Type is cut with an ellipsis in the print view (CSS) and in the PDF and the image (`clipToWidth`), so a row never takes a second line and a card is as tall with a patch as without. Every value in the enclosure table and in the fixation table is centred on the cards, on the screen, in the print view, in the PDF and in the image. The exceptions are the Type column and the fixation name, which stay left.

A chip is a rectangle 3.4 mm wide and 8.4 pt high, centred in its cell, with the digit in bold 7 pt on it. The white chip has a 0.2 mm black outline, and so has the empty box of a blank cell. The chips print in colour on the pocket cards. The same colours fill the dropdowns on the screen card.

Colours follow the resistor code. The shades are chosen for a black and white print as well. Printer luma is 0.299 R + 0.587 G + 0.114 B on values of 0 to 255. Ordered from dark to light the ten chips are black, brown, blue, violet, red, green, orange, grey, yellow and white, and each step is at least 20 out of 255, so no two chips look alike on a grey print. The digit on each chip is white on the dark chips and black on the light ones, and every pair has a contrast ratio of at least 4.5 to 1 (WCAG relative luminance). `src/engine/patch.test.ts` asserts the order, the steps, the contrast, and the outline on the white chip alone.

| Digit | Colour | Chip | Digit colour | Contrast of digit on chip | Printer luma |
|---|---|---|---|---|---|
| 1 | brown | #3f1d08 | white | 15.1 | 37 |
| 2 | red | #ec4444 | black | 5.5 | 118 |
| 3 | orange | #ffa640 | black | 10.8 | 181 |
| 4 | yellow | #fff040 | black | 17.8 | 224 |
| 5 | green | #40c050 | black | 8.9 | 141 |
| 6 | blue | #1840c0 | white | 8.3 | 67 |
| 7 | violet | #8438c8 | white | 6.2 | 95 |
| 8 | grey | #cccccc | black | 13.1 | 204 |
| 9 | white | #ffffff, with a black outline | black | 21.0 | 255 |
| 0 | black | #000000 | white | 21.0 | 0 |

The steps from dark to light are 37 (black to brown), 30, 29, 23, 23, 40, 23, 20 and 31 (yellow to white). The colours are a first choice and are expected to change after a test print. Change them in `PATCH_COLOURS` and the table above together.

## Images

A stacked array that has fixations shows a small block under the facts: a heading row (`Fixations`, `X (m)`, `Y (m)`, `Z (m)`) and one row for each position, with the values as the report prints them. The Z is the report's own. The ground offset is not taken off it, which matches the pickup positions in the rigging summary and the Position X, Y, Z fact. The block is one heading row and one row for each position, plus a gap, so four positions cost about five rows and a gap. A stacked card with fixations can therefore be taller than a pocket panel, and a tall stack may need a long column. A name longer than 12 characters is cut with an ellipsis on the card, in the PDF and in the image. The cut keeps it inside its column and keeps the row height. The report's own names are two letters. `layoutPocketCard`, the print stylesheet (`.pc-fix`), the image layout and the screen card all draw it from the same data.

Card content (`src/print/card-content.ts`) is plain data that both the print card and the image draw from, so they cannot disagree. `array-image.ts` turns it into a list of drawing steps (text, lines, boxes) and draws them on a canvas at twice the size. Canvas text needs no markup, so it works under the strict CSP. The layout is pure and has unit tests. Playwright checks that the download is a real PNG of the right width.

## The QR code

`src/print/qr.ts` makes the code on this device with `qrcode-generator` (MIT, no dependencies, about 20 KB) and draws it as one SVG path. The address is `APP_URL` in `src/app-info.ts`. A test decodes the picture back to the address with `jsqr`, which is a test-only dependency.

## CI and deploy

`.github/workflows/ci.yml` runs on every pull request and on every push to a branch other than main, and it can be called by another workflow. On Ubuntu with Node 24 it runs `npm ci`, typecheck, lint, the unit tests, the build, then installs Chromium, Firefox and WebKit and runs `npm run e2e` (two workers, one retry). When something fails it keeps the Playwright report for 14 days. The sample PDFs are not in the repository, so the tests that need them skip in CI.

`.github/workflows/deploy.yml` runs on every push to main, and by hand. It first calls `ci.yml`, so main is checked there. Only when every check passes does it build the app and publish `dist/` to GitHub Pages. One deploy runs at a time, and a deploy in progress is not cancelled.

Commit and push only when the owner approves, because a push to main deploys. Watch a run with `gh run watch <id>`. If the browser install step hangs, cancel the run with `gh run cancel <id>`, wait until it reads completed, then `gh run rerun <id>`. Before any push, check the change for real names, venues, email addresses and Soundvision reports.

## Later ideas

- Print an array to a receipt printer or similar narrow printer (see [receipt-printer-plan.md](receipt-printer-plan.md)).
- A larger type size on pocket cards that have room to spare.

## The interface

- The page opens on a screen that explains what the app does and does not do. A PDF can be chosen or dropped anywhere on the page.
- A report with an error-level problem shows only the problem list, not the figures.
- A report with checks shows the sheet and the list of things to compare with the PDF.
- Every status has a word as well as a colour: READ OK, CHECK, ERROR, WARNING, CAUTION.
- Colours for Day and Night are tokens in `src/ui/styles.css`, and the Theme button cycles Auto, Day and Night. `src/ui/contrast.test.ts` checks them against WCAG 2.1 AA.
- On a phone (40 rem and under) the header buttons sit in a menu that closes after each choice.
- pdf.js and its worker load only when a PDF is opened, and run under the strict CSP.
- Components are tested by rendering them to HTML (`src/ui/render.test.tsx`), and the whole flow by Playwright tests.

## Not done yet

- The update prompt is not covered by an automated test, because it needs two deployed versions. It is covered by hand before a release.
- The sample fly sheet's Btm Height + 1 row is deliberately left out.
- Folding sheets are out of scope. Cabling is limited to the cable patch on the cards: a feeder and a way digit for each enclosure, typed by the person, with no lengths, loads, counts or checks. Cabling sheets from other tools are out of scope.
- Only Soundvision is supported. Other tools would need their own reader.
