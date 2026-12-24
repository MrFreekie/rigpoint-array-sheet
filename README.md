# RigPoint Array Sheet

Turn a Soundvision report PDF into a short, readable page of the array and rigging information, and print it.

RigPoint Array Sheet is the second app in the RigPoint family. It follows the same rules: everything runs in the browser, nothing is sent anywhere, and the app is honest about what it has and has not checked.

## What it is for

The app reads a Soundvision report PDF and shows what it states to the crew on the ground, in a form they can use to deploy the system quickly: pocket cards, a rigging summary and a rigging plot.

On top of that it manages the file (saving, revisions, approval, updating from a newer PDF), lets the crew write patching notes on each card, and gathers the rigging information in one place. The rigging plot is a starting point and an aid for developing a fuller rigging plan. It is not that plan, and it is not CAD or an engineering sign-off.

## Where it is

You can open a Soundvision PDF and see a fly sheet card for every array, a rigging plot and a rigging summary. You can type the show details. Behind the pencil button on each card is an Edit pop-out for the fields you type for that array: a title (up to 60 characters), a note for the crew (up to 300), a plot symbol and an additional weight for each pickup, the pickup to max depth that gives the array its box on the plot, and a build level offset. On the card itself you type a feeder and a way for each enclosure (a feeder only for L1, L1D, L2 and L2D), group the enclosures into carts, choose which arrays are printed and which go on the rigging plot, and delete an array and bring it back.

You can save the lot as a file, open it again later, print it, save it as a PDF, save each array as an image, and share the PDF or a card from a phone. Notes for the whole show and a cloud link have a panel of their own. A name or department and a date typed for Approved by print beside the status once the file is Issued. The rigging plot can be downloaded as a DXF, a venue can be drawn under it and moved along Y, and you can add auto cable picks, cable bridges and points of your own. The letters that start each label (PA, CP, CB and C to begin with) can be changed in Settings. A logo of your own can go on the cards and the plot. The app installs on a computer or phone and works with no signal once it has been opened once.

## The rigging plot

The rigging plot is under development and may include errors. Check it against the Soundvision report.

It is a plan view of the arrays ticked Include on rigging plot, which is every array until you untick one, drawn from the report's Position, spatial dimensions and azimuth. Stage is at the bottom and the audience at the top. House left is on the right of the page, as Soundvision shows it. The origin is labelled with the note you type in Soundvision Origin (P0), in the row under the plot preview. The Grid size in Settings sets the spacing of the grid lines (10 m to start with). The Show side labels on the rigging plot tick names the four sides, and can be unticked for a show in the round. The Show CL on the plot tick marks the Soundvision Y axis. Pickups are numbered, each array is labelled with its total weight and the distance between its two pickups, and a table lists every point with its X and Y. A bar 100 mm long lets you check the scale on paper. An array with a pickup gets its dashed box once you type its pickup to max depth, which the report does not carry. A stacked array is drawn too. So is an array with no pickup, but the report does not say what holds that one up. The plot has a credit line under its footer. Print rigging plot, beside the preview, leaves the page out of the printout and the PDF when you do not want it.

The X axis button under the plot can also add a labelled line at a Y you type, such as a downstage edge, and use it as the origin, so that Y on the plot, the rigging summary, the card fixations and the DXF is counted from that line.

Each pickup has one of four symbols: a square, a circle, a triangle or a diamond, each with a cross. You pick the shape on the card. Each shape has a value written for it, 2 t, 1 t, 0.5 t and 0.25 t to start with, which you can change in Settings, for example to 1.5 t, up to 12 characters. Any shape can be picked for any array, whatever its weight. The value is the planned rating of the pickup. The rigging summary and the plot print it beside the load and flag a pickup when the report's total array weight is over it, with a red warning sign in the Rating column of the summary and a ! on the plot. The mark is a design guide only. It does not count an additional weight you type, and a value that is not a number followed by t or kg gives no mark.

Download DXF saves the plot for a CAD program, in millimetres at full size (1:1), with the origin at 0,0 and the elements on separate layers.

Under the plot, the Venue button opens a box where you can import a venue from the text file that SU4SV, the SketchUp to Soundvision converter, writes. It is drawn as pale grey lines under the plot, shaded by height (darker is lower), with a tick for each SketchUp layer. The lines are a visual guide for crew on site, and the Soundvision origin governs. A model over 60,000 lines, 300 layers or 8 MB is refused. A file holds one venue. If its zero is not where the Soundvision origin is, you can move it along Y in the same box. The venue never changes the scale or the page, and it goes into the DXF only if you tick Include venue in the DXF.

An array is built from carts of three or four enclosures, sometimes six. Each card shows its carts and prints every other cart shaded, so a crew can see where one cart ends and the next begins. A Carts row on every card counts them by model, for example 4x K2 & 2x KARA II, and the fly sheet and the rigging summary count the carts of the whole system, both sides of a mirrored pair included. The carts are cut from a size for each type of enclosure (the Settings button holds the table, and it starts with K1 and K2 four to a cart and KARA II and KARA three), and a new cart always starts where the type changes. A flown array is counted from the top and a stack from the bottom. You can cut any array by hand with a break between two rows, and the app keeps what you did until you choose Back to automatic. Settings also holds the grid size, side labels, label prefixes and symbol values of the plot, your logo, and whether the exact mirror images are shown. The origin note and the venue are in the row under the plot preview.

## Tuning sheet

An extra for the system tech, not part of the core sheet. The Tuning button opens a table of the delay, gain, Autofilter, LF Contour, LF polar pattern and zoom the report states for each array, with the delay and gain of its Soundvision groups under them. The FIR and air figures are not read. It can be saved on its own as a PDF or an image, and it is never part of the main PDF or the cards.

## Printing, PDF and images

Download PDF makes the PDF in one click, with no print window. Print / PDF opens the print window instead, for printing on paper straight away.

Type the show, the venue, the engineer and the company once, and they go on every pocket card. Every array card has a Print this array checkbox, ticked to begin with. Only the ticked arrays are printed or saved as images, and the rigging page lists only their pickups and fixation positions. The choice is saved with the file. Under the rigging plot, Print rigging plot and summary prints just those pages, Download rigging plot PDF saves them, and Save image saves the plot as a PNG.

Each A4 page holds four arrays in a two by two grid, in the order of the report. Fold the page in half twice and every array is on its own A6 panel, small enough for a pocket. Dashed lines mark the folds. An array taller than a panel goes in a long column instead. A panel holds 19 enclosure rows with a motor load line, the carts row and the Panflex line, or 18 when a Z-axis zero is typed, and 21 for a plain array of one model. A typed additional weight costs no row, because the printed card does not carry it. An array of 22 rows or more therefore goes in a long column. An enclosure with two or four Panflex pairs counts as two or four rows. Long warnings, a long frame name or a long title can cost a row or two. A stacked array with fixation positions costs about five more rows and a gap, so a tall stack may need a long column. A long column is the full height of the page, two to a page, folded once, with a dashed line down the middle at the fold, as on the pages of four. Long pages come first, then the pages of four, then the rigging plot, and the last page is the rigging summary, with a QR code at its foot that opens this app. It lists the pickups, then the fixation positions, of the arrays chosen for printing and of the mirrors their cards stand for. The rigging summary on screen lists every array. If you type a cloud link in the Notes panel, the rigging summary and the first page of the plot print it with its own QR code.

Every pocket panel carries its own header and footer, so a folded card still says whose it is. The top of the header is the show, the venue (or Venue not typed) and the date, in bold, over up to two lines. The date is the show date when one is typed, and otherwise the revision date. Beside them come the status and revision, then the engineer and the company, whichever are filled in, with the name and date typed for Approved by at the right. A Draft never prints an approval. With a build level offset typed, the Soundvision Z zero has a line of its own on the card, so it is never cut short. The footer has the time the card was printed and the page number, with a credit line under it. The cards name no file, no app version, no Soundvision version and say nothing about saving. An array with a single pickup shows its position in a Frame/Bar Hole row, and an array with a front and a rear pickup adds the spacing between them to its Pickups row. Drafts carry a DRAFT mark on every pocket panel, so each folded card is marked, and on the plot, the rigging summary, the card, plot and tuning images, with a DRAFT line first in the DXF notes. The sheet is black on white whatever theme the screen is in.

Save image on a card saves that array as a PNG. Download Images (the number is how many arrays are ticked), in the header, saves one for every ticked array. Your browser may ask whether to allow several downloads.

Where the browser can share files, as on most phones, Share PDF in the header and Share on a card hand the PDF or that card's image to your device's share sheet, so you can send it in a message. Nothing goes anywhere until you pick where.

## Install it, and use it with no signal

In Chrome or Edge, click the install icon at the end of the address bar and choose Install. On Android, use Add to home screen. On iPhone, use Share, then Add to Home Screen.

Once you have opened the app once, it works offline, installed or not, including opening a Soundvision PDF. When there is a new version, the app shows "Update available, reload". Press Reload when it suits you. The app never updates in the middle of an edit, and unsaved changes are offered back after the reload.

See the [user guide](docs/user-guide.md) for a short walk through. A plan for printing one array on a small battery receipt printer is in [docs/receipt-printer-plan.md](docs/receipt-printer-plan.md).

## Saving and files

Save writes a file named like `2026-11-15 - Show name - Venue (Rev B 2026-11-20).arraysheet.json`: the show date, the show name and the venue as typed, then the revision with the day it was saved. Anything left blank is left out of the name, and a first issue with no revision has no brackets. The PDF, the DXF and the tuning sheet use the same name. In every browser it arrives as a download. In Chrome and Edge on a computer, Open and Save use the browser's own file picker, so Save writes back to the same file each time, Save As picks a new one, and Recent lists the files you used last. A new revision never writes over the file it came from. The file holds what the PDF said, what you typed, the status and the revision, so it reopens exactly as saved, without the PDF. Open takes either a PDF or one of these files. In the installed app on a computer, double-clicking one of these files opens it. On Android you can share one of these files, or a Soundvision PDF, straight into the app.

The file format is `arraysheet/36`. Older files are upgraded when opened, and a file from a newer version of the app is refused rather than opened and trimmed. Each format step added something that an older copy of the app would have dropped. The steps are listed in [docs/development.md](docs/development.md).

Each file has a status, Draft or Issued. Issued means the design is good to build, with no changes, as approved by the relevant departments. An Issued file is read-only. The revision is free text of up to 20 characters, such as Rev 3 or Option 2. To change an Issued file, press Create new revision. That starts a draft with the revision stepped by one (Rev 3 becomes Rev 4, Rev B becomes Rev C), sets the revision date to today, clears Approved by and its date, and is saved under its new name. A revision the app cannot step is left as it was, and you type the new one. An Issued sheet prints a short line on the plot and summary, and the revision date prints beside the revision. Before you print or download one from a file that is not saved, the app asks you to save first, and saving an Issued file with no revision asks once. Update from PDF on an Issued file shows a message asking for a new revision. A file saved with an older status opens as Issued and read-only, and says so. One saved as Superseded also prints a line on every output saying a newer revision replaced it, until you create a new revision.

If you have a saved file open and a newer PDF arrives, press Update from PDF. The app lists exactly what differs, and you choose Update from new PDF or Keep as saved. Your show details, offsets, print choices, titles, notes, pickup depths, plot symbols, additional weights, cable patches and venue stay with the arrays of the same name. Cable bridges and custom points are kept as typed. A symbol goes back to 1 t if its pickup is gone. A cable patch is cleared, and listed, if the array has a different number of enclosures. An array you deleted comes back if the new PDF has it.

While you have unsaved changes, this browser also keeps a copy and offers it back after a crash or an accidental close. That copy is a safety net. Save to a file to keep your work.

To try it, run `npm install` and `npm run dev`, then open the address it prints.

## What it reads

Soundvision reports from L-Acoustics, version 2026.3.1 so far. For each array (Soundvision calls them sources) it takes:

- the array name, the groups it sits in, and whether it is flown or stacked
- the enclosure type, angle, site angle and top and bottom heights of each row, plus the Panflex setting
- the bumper, the number of motors, each pickup position and its coordinates
- the fixation positions of a stacked array, when the report states them
- the position, site, azimuth, size, bottom elevation, top site and bottom site
- the array weight, the enclosure weight and the motor loads
- the mechanical warnings Soundvision prints

Figures are shown as the PDF prints them, in kilograms and metres. The delay, gain, Autofilter, LF Contour, LF polar pattern and zoom are read for the tuning sheet only. The FIR and air compensation figures are not read.

## What it does not do

It calculates almost nothing. Totals, loads and angles come from the PDF. The only sums are these.

- The build level offset taken off a height.
- The plan distance between two pickups.
- The place on the plan where two lines through pickups cross, for an auto cable pick.
- An additional weight you type for a pickup, which is added to that pickup's load and to its array's total weight and always shown as its own item. Every card has one Weight line that shows the total array weight the report states, and the plot and the summary give the total with the additional weight added.
- For a cable bridge you type, the positions, heights, length and tilt of its pickups, the share of its typed weight that each pickup carries, and the total of each bridge in the Bridge weights table (its weight plus the additional weights of its pickups).

The cable bridge figures are worked out with simple maths as a guide. They are marked with a star, you must check them, and they are never added to an array's load or total. The weight of an auto cable pick or a custom point is shown only. If the PDF and your own sums disagree, the PDF is what the app shows.

The cable patch is only what you type: a feeder (a cable number) and a way (a digit or short text) for each enclosure, up to six characters each, and the Amp IP and Output of the amp that drives it. The Amp IP is a short device number such as 12 or 1.12, and the Output is A, B, C, D, AB, CD, ABC, BCD or ABCD. The app does not count any of them, check them, warn about a repeat or work out a length or a load. The Amp IP and Output columns are off until you tick them in Settings, and print on the cards only when you have typed something in either.

It does not check that a rig is safe. Soundvision's own warnings are passed through, and that is all. The rating mark is a design guide and not a check of the rig.

When something cannot be read, the app says so and names the array. It never fills the gap with a guess. A report in pounds or feet is refused, because the app reads kilograms and metres only.

When two arrays are exact mirror images, left to right or front to back, the card on the screen shows one and says `Also mirrored with: <name>` under its title, and adds that an additional weight you typed applies to both sides. The printed sheet, the PDF and the images leave that line out. A button above the cards, and a tick in Settings, show both. Only the report decides which arrays are mirrors, so a title, note, build level offset, cable patch or carts you typed never splits a pair. A card that stands for a pair prints its own. A front to back pair is only found when the arrays have no fixations and the same Panflex figures.

The Panflex label on a fly sheet (for example 90 On) is also worked out by the app. That rule is described in [docs/development.md](docs/development.md).

Read the [disclaimer](DISCLAIMER.md) before relying on any sheet. It is printed word for word on the last page of every printout, except that the paragraph on cable bridges is printed only when a bridge is listed.

## Privacy

The PDF is opened on your device. There is no server, no account, no tracking and no outside network call. A file leaves your device only when you save, share or send it yourself.

## For developers

Node.js 24 or later.

```bash
npm install
npm run ci
```

See [docs/development.md](docs/development.md) for the layout and how the tests work.

## Licence

Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0). See [LICENCE](LICENCE) for the full text.
