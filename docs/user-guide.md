# User guide

RigPoint Array Sheet turns a Soundvision report PDF into pocket cards, one for each array, with a rigging plot and a rigging summary at the end. It is a tool for the crew. The plot is a starting point for developing a fuller rigging plan. It is not that plan, and it is not CAD or an engineering sign-off. This guide covers what you need on the day, in the order you will need it.

## Open a report

1. Export the report from Soundvision as a PDF, in kilograms and metres.
2. Press Open and choose the PDF, or drop it anywhere on the page.

The PDF is read on your device. Nothing is uploaded. Open also takes a file you saved from this app. A PDF over 30 MB or 400 pages is refused, and so is a saved file over 8 MB.

You will see one of three messages above the cards.

- READ OK: every line in the array sections was understood and the report's own figures agree with each other.
- CHECK: something looks odd, such as a line the app did not understand. Each item names the array. Compare it with the PDF. A pickup the report gives a negative motor load means the array pushes up at that pickup, so check the pickup positions in Soundvision before rigging. When Soundvision prints a warning for that array, it is on the array's card and there is no CHECK at the top. Otherwise the app adds one. The figure is shown as the report states it.
- ERROR: the report cannot be relied on, for example because it is in pounds or feet. The cards are not shown.

Soundvision reports from L-Acoustics, version 2026.3.1, have been tested. If a newer version changes the layout, lines the app does not understand appear as CHECK items.

## The buttons at the top

Open and Save are always there. On a phone the rest sit under Menu, which closes after each choice.

- New starts again. It asks first when you have unsaved changes.
- Recent lists the files you used last. It appears in Chrome and Edge on a computer, once there are some.
- Save As picks a new file. It appears in the same browsers.
- Update from PDF compares a newer report with the open file (see A newer PDF arrives).
- Create new revision appears on an Issued file.
- Print / PDF, Download PDF, Download Images and Share PDF make the printed sheet (see Print, download or save images). Share PDF appears only where the browser can share files.
- Tuning and Settings open their own boxes.
- Theme cycles Auto, Day and Night. The printed sheet is black on white whatever you choose.

## Fill in the show details

Show, venue, system engineer, company and Soundvision Z zero go on every pocket card, so a folded card still says whose it is. Soundvision does not state the venue, so type it: a card with no venue typed says Venue not typed, and never borrows the Soundvision project name. The Soundvision Z zero is a note that says what the Soundvision origin is. Type it in the row under the rigging plot preview. With no build level offset typed, the key under the card says heights are from the Soundvision origin and names it. With an offset typed, the card has a line of its own for the Soundvision Z zero, so it is never cut short, and the key says heights are from the build level.

Show date is optional. Pick it with the date field and it prints day, month, year, for example 23/10/2026, beside the venue on every pocket card, on the rigging plot and on the rigging summary. It is separate from the date inside the Soundvision report. Leave it blank and nothing is printed. The app does not save a date that is not a real one, and a saved file that already holds such a date opens with it left blank and says so.

Soundvision Origin (P0) says where the Soundvision origin is, for example DSE, Iron Line or Arena Centre. It is printed on the rigging plot and in the DXF notes. Leave it blank and they say Origin location not typed. Type it in the row under the plot preview.

Build level offset is how far below the report's heights your floor is. A report height of 9.4 m with an offset of 0.3 m shows as 9.1 m. Type it in the Edit box of each card that needs one. There is no offset for every array. If you leave it blank the heights of that array are the report's own, and nothing is flagged. A mirror image that has none of its own takes the offset of its partner.

Notes for the whole show have their own Notes panel below the rigging summary. Use it for anything the whole crew needs to know, up to 500 characters, with line breaks kept. It prints under a small Notes heading at the end of the rigging summary page, after the tables and above the small print, and only there. Leave the box blank and the page is unchanged.

The Notes panel also has a Cloud link. Type a short web address (http or https, up to 100 characters) for the hosted copy of the PDF. The rigging summary then prints a Cloud Link under the notes, with a QR code, the address and a line that invites the crew to click or scan for the most up to date version. The first page of the rigging plot prints the same link at the bottom right, under the key. If the table is long, a few of its rows move to the next page to make room. In the downloaded PDF both the QR code and the address are clickable. Text that is not a web address is not printed and is not saved.

A logo of your own can go on the pocket cards, the card images and the rigging plot. In Settings, under Logo, choose a PNG or JPEG picture. It is shrunk to fit and saved inside the file, so anyone who opens the file prints the same logo. Remove logo takes it off. When the app is installed on your device, it also keeps the last eight logos you chose and lists them to pick from, with a Forget button on each. A page open in a browser tab keeps none. The logo is not in the DXF, on the rigging summary or on the tuning sheet.

Status, Revision, Revision date, Approved by and Date approved are described under Status and revisions. Revision date cannot be typed: it is set when you create a new revision, and it is shown here so you can see it.

## Check the cards

Each card shows what the report states: weights, motor loads, heights, site angles, azimuth, frame, pickups and Soundvision's warnings. A stacked array shows its fixation positions when the report lists them, with X, Y and Z as the report prints them and no build level offset taken off. Every enclosure has a row with its Panflex label, for example 90 On. A ground stack that Soundvision lays out in columns or in rows keeps its own labels in the first column, such as `C1 #1` or `R2 #1`, under the heading Col # or Row #. An array with a single pickup shows its frame and the position number in one Frame/Bar Hole row. An array with a front and a rear pickup (or a left and a right one) adds the distance between them to the Pickups row, for example Front 6, Rear 8 · Spacing 0.90 m. It is the figure in the Spacing column of the rigging plot's table, the distance on the plan from X and Y only, so the heights of the two pickups play no part, rounded to two decimals. The printed cards, the PDF and the images carry neither the configuration nor the Soundvision group under the title: both are on the screen card only. On the printed card the facts sit in two halves. Each half holds whole groups of rows: Array weight alone, Front and Rear motor load together (or Left and Right), Top height and Bottom height together, Top site and Azimuth together. A pair stays in one column, and a row the report does not state leaves its partner on its own. Frame, Pickups and Carts run the full width under them because their values are longer, and so does any pair too wide for a half.

Some arrays hang from a front pickup and a pullback pickup. The second one is then called Pullback on the card, the rigging summary and the plot, with its load as the report states it. On the plot drawing the word follows the load beside its point. It takes a plot symbol, an additional weight and a feeder and way like any other pickup. No spacing is printed for such an array, because the spacing is a front to rear figure.

Every card has one Array weight line, for example `Array weight 414.2 kg`. It is the total array weight as the Soundvision report states it, and nothing else. A weight you type for the pickups is not on the card: the rigging plot and the rigging summary add it and show it on its own. The motor loads stay as the report states them and are not added up. They need not sum to the array weight, and the plot and summary totals never come from them. A dash stands for a figure the report did not state or the app could not read.

Under the table every card carries a key. The key says which level the heights are measured from: the Soundvision origin, named by the Z zero you typed, or the build level, which is the Soundvision height less the build level offset. No figure on a card is starred, so the key has no line about stars. When a Panflex label on the card says On or Off, one more line follows the key: Panflex: On = On Stage, Off = Off Stage. A figure the report did not state, or the app could not read, prints as a dash, with no sentence to say so. The key and its notes sit a little apart from the table and from each other, so the Heights line and the Panflex line read as two notes. The same key is on the printed card, the PDF and the card images. The tuning sheet leaves a missing figure blank, and its footnote says a blank cell means the report did not state it or the app could not read it.

Every card has a pencil button beside its name that opens its Edit box. The Edit box holds everything you type for that array.

- Card title: one line of up to 60 characters.
- Notes for the crew: up to 300 characters.
- Plot symbol for each pickup.
- Additional weight for each pickup.
- Pickup to max depth, for an array with a pickup.
- Build level offset.

Done or Escape shuts the box. On an Issued file the boxes are switched off, except the plot symbol. The print and plot ticks, the carts and the Feeder and Way boxes stay on the card.

### Card title and notes

Type a name in Card title and it replaces the array name on the card, the printed sheet, the PDF, the images, the rigging plot, the DXF and the rigging summary. Clear the box to go back to the name in the report. The card on the screen then carries a small line, Soundvision name, with the name from the report, so the two can always be matched. The printed sheet, the PDF and the images do not carry that line. Update from PDF still finds the array by its report name, so the title survives an update.

The note prints on the card under the title, after the word Note, with the line breaks you type. It is not shown on the rigging plot, the DXF or the rigging summary.

### Additional weight

Each pickup has an Additional weight (kg) box in its Edit box, for something the report leaves out, such as a bridle, a hoist or a lighting bar. An array with two pickups has one box for the front and one for the rear, or for the left and the right when the report names them so. Leave it blank for none. Type plain digits and a point, with at most two decimals, up to 100000 kg. The unit is kilograms and is shown beside the box, so you never type it.

Every number box follows the same rule: additional weights, build level offsets, pickup depths, the grid size, the venue move, custom point and cable bridge figures, and the weights of cable picks, custom points and bridges. Weights and metres take two decimals. A cable bridge azimuth takes one, and a cart size is a whole number from 1 to 24. Only a point counts as a decimal point, so `12.5` is read and these are not: `12,5`, `12.5 kg`, `1,250`, `1.250` (three decimals), `1e3` and a minus where the box takes none. A box that cannot use what you typed turns red and keeps your text. A message beside it quotes what you typed and says what the sheet does instead. For a figure with too many decimals it asks for two at most, such as 0.3 or 12.25. For one left unfinished, such as `12.`, it asks you to finish the number. The message stays until you type something the box can use, even after you leave the box or close the Edit box and open it again. A figure outside the limit of the box, such as 100001 kg for an additional weight, stays in the box with a message saying it is outside the limit, and is not used until it is in range.

A few boxes also ask you to check a figure that is large but not impossible. Over its check limit the figure is still used, printed and saved exactly as typed, and a message that is not red stays beside the box, for example: That is more than 2000 kg. Check it is right. It is used. It does not block saving or printing, and it marks nothing on the cards, the plot or the summary, where the figure is shown and starred like any other you typed. It goes when the figure is back inside the limit.

| Box | Asks you to check over | Not used over |
|---|---|---|
| Additional weight, and the weight of a custom point or cable pick | 2000 kg | 100000 kg |
| Weight of a bridge and its cable run | 5000 kg | 100000 kg |
| Build level offset | 20 m, up or down | 1000 m, up or down |
| Venue move, and X and Y of a custom point or a bridge | 200 m, either way | 9999 m, either way |
| Z height of a custom point or a bridge | 50 m, either way | 9999 m, either way |
| Pickup to max depth | no check limit | 20 m |
| Grid size | no check limit | 1 to 100 m |
| Cart size | no check limit | 1 to 24 |

A figure exactly at a limit is inside it. A build level offset over 1000 m counts as one that cannot be read, so the heights stay hidden and the cards stay blocked until it is fixed.

The sheet counts a red box as blank, so a figure it refused is never printed or added to a load. A file saved with a red box holds that box blank, and the notice after saving lists the boxes it saved blank. The figures of a cable bridge (its position, heights, length, azimuth and width) are the exception. A red one leaves the bridge not placed, and the box says so. It is saved exactly as typed, so the file opens with the box still red and the bridge still not placed, and never with a default nobody typed. Only the weights of a bridge are saved blank. The safety copy kept in the browser holds red boxes blank like a save does, and says which after you restore it. A cart size in red leaves that type as one block, and an unreadable grid size draws the grid at 10 m.

A blank build level offset means no offset: the heights are the report's own and nothing is flagged. An offset that cannot be read does not count as blank. The heights of that array stay hidden and the cards stay blocked (print, PDF, card images and share) until you fix it, because a blank would quietly print heights from the Soundvision origin. The rigging plot, the rigging summary, the plot image, the DXF and the tuning sheet show no build level heights, so they still print. A file from an earlier version that holds an offset such as `1,5` or `0.3m` opens with it written as a plain figure (`1.5`, `0.3`), so the heights do not change. One with more than two decimals, such as `0.125`, is rounded to two and the notice says how many. One over 1000 m, which a box now refuses, is left blank so the heights show from the Soundvision origin, and the notice names the array and the figure that was typed. On a read-only file, create a new revision, then type a figure again.

The weight is added to that pickup's load on the rigging plot, in the label and in the table, and to the array's total weight. The plot and the rigging summary give the same total, the report's array weight plus the additional weight, even when the report's motor loads do not add up to its array weight. A weight is typed once and applies to both sides of a mirrored pair, whether or not you show the mirror images. On the card that holds it, the Edit box says so under the weight (Also applies to the mirrored array). On the mirror image the weight boxes are switched off and say which array to type it on. The mirror's rows in the Rigging Point Static Loads and Array weights tables end in (mirror), and one line under the tables and in the small print of the plot says that an array that mirrors another takes its weight.

Every value you type or change in the app ends in a star on the plot and the rigging summary, and a sentence says so: All values are from Soundvision unless marked *, which is a value typed or changed in the app. That covers loads with an added weight, the weight and position of an auto cable pick or custom point, and every figure of a cable bridge. Without any, the plot and its small print are as they were.

### Pickup to max depth

Soundvision shows the distance from the pickup (the rear pickup when there are two) to the rear of the array, but the report does not carry it. Type it in metres, above 0 and up to 20, and the rigging plot draws that array's box. See Arrays on the plot.

### Mirrored arrays

Arrays that are exact mirror images of each other show once, whether the mirror runs left to right or front to back. The card on the screen has a small line under its title that reads `Also mirrored with: <name>`, with the name of the other array. When you type an additional weight on a card that stands for a pair, the line adds that the additional weight applies to both sides. The printed sheet, the PDF and the images leave that line out, and the rigging summary and the plot still say which arrays take a weight typed for another. Choose Show them, in the line above the cards or in Settings, to see both.

Only the Soundvision report decides which arrays are mirror images. What you typed on an array, such as its title, note, build level offset, cable patch or carts, never splits a pair. The card that stands for a pair shows and prints its own title, note, offset, patch and carts. What you typed on the other array is kept in the file but not printed. Choose Show them to see, edit and print the other array on its own card. If the shown card has no build level offset of its own, it uses the one typed on its partner.

Copy to mirror is a button on each card that has a mirror image. It copies the feeder, way, output, plot symbols, pickup to max depth and build level offset to the other array and replaces what is there, without asking and with no undo. An empty box, a symbol left at 1 t and a figure shown in red are not copied. Where the report names the pickups left and right, the front and rear symbols change places to suit the mirror. The Amp IP, title, note and carts stay as they are, and so does the motor patch in the rigging summary. An additional weight needs no copy, because it already applies to both sides.

Settings also has Copy changes to the mirror as I type, off to begin with and saved in the file. While it is ticked, each change to one of those items is written to the other array, including clearing a box. The feeder and way of an array pickup in the motor patch are written to the matching pickup of the other array as you type them. The control channel is not, because each motor has its own. Ticking it copies nothing that is already typed, so use the button for that. Restoring a deleted array or updating from a newer PDF does not copy again. A read-only file has no button.

An azimuth of 180 and an azimuth of -180 are the same heading, so two arrays that both face 180 can be a pair. Soundvision names the copies it makes with YZ Sym of or XZ Sym of in front of a group name, and that prefix is ignored when two arrays are compared. Everything else must match exactly, so two arrays that differ only in the text of their Configuration, such as a left and a right high frequency setting, are not paired. A front to back pair is only found when the arrays have no fixations and the same Panflex figures.

### Deleting an array

Each card has a bin button at its top right, and holding the pointer over it shows Delete array. A deleted array leaves the cards, the printed sheet, the PDF, the rigging plot, the DXF and the rigging summary, and the checks that concern only that array are hidden. Mirrored arrays stay together until one is deleted, and then the other has a card of its own.

Undo delete brings back the last array you deleted, and it can be pressed again for the one before. The undo list lasts for the session only. A list under the cards shows what is deleted, each with a Restore button, and that list is saved with the file, so you can restore an array after reopening it. A deleted array stays in the file, marked as deleted, so deleting and restoring does not make the file any bigger. An Issued file cannot delete or restore.

## Carts

An array is built from carts, usually three or four enclosures to a cart and sometimes six for a small format box. Each card has a Carts line that says how the enclosures are grouped, for example Carts: 4 + 4 + 3 + 3, and it says set by hand when you cut the carts yourself. It also has a Carts row among its figures that counts them by model, in the plainest form, for example 5x KARA II, with no word carts and no split of the sizes. A cart that is only part full counts as a cart, so 10 K2 on carts of four is 3x K2. An array of mixed models counts each model: 2x K2 & 1x KS28. The model is the enclosure name as Soundvision prints it, so KARA and KARA II are counted apart. A model with no size in Settings is not counted, so it has no Carts row on its card and is left out of the count for the whole system. A card with no counted model has no Carts row, even when you cut it by hand.

The count for the whole system is under the heading of the fly sheet, above the cards, on the screen only. It reads, for example, Carts in the system: 6 KARA carts, 4 K2 carts. Includes mirrored arrays. It counts every array that is not deleted, whatever is chosen for printing, and it counts both sides of a mirrored pair, even though one card prints for the two. It follows your hand cuts and the sizes in Settings. It is not on the rigging summary, the card pages or the card images. On the printed card the Carts row is short: the count of each model, for example 4x K2 & 2x KARA II, with no sum and no word cart.

The app cuts the carts from a size for each type of enclosure. The sizes are in Settings, under Cards. K1 and K2 start at four to a cart, and KARA II and KARA at three. A type with no size is not cut, so its enclosures stay one block until you cut them, and the app does not count it. A new cart always starts where the type changes, so eight K2 above six KARA II come out as 4 + 4 + 3 + 3. A flown array is counted from the top, so a short cart is the last one. A stack is counted from the bottom, so a short cart is the first one at the top. Where a stack is laid out in columns, a cart never runs from one column into the next.

To change one array by hand, choose the small break button in the first column between two rows to start a new cart there, and choose it again to take the break out. Where the type changes there is a fixed line instead of a button, because a new cart always starts there. Once you have cut an array by hand it stays as you cut it, even if you change the sizes, and a Back to carts set by the app button appears on its card. Choose it to put the array back to the sizes in Settings.

On the printed card, the PDF and the image, every other cart is shaded a light grey, counted from the top, and the first cart is left white. The grey runs right across the row. A colour chip keeps its own colour on it, and a blank pencil box stays white. The grey is light. It prints the same in black and white, and shading changes nothing about the size of a card. On screen the same carts are banded and marked with a solid line where each begins.

The carts are saved with the file. An Issued file shows them but cannot change them. Deleting an array and restoring it keeps its carts. Update from PDF keeps the carts you cut by hand when the array of the same name has the same enclosures in the same order. If the enclosures differ, that array goes back to carts set by the app and the comparison lists it. The sizes in Settings are not touched.

## Cable patch

Every card has two text boxes on each enclosure row, Feeder and Way, after the report's own columns (an array of L1, L1D, L2 or L2D enclosures has the Feeder box only), and can also have an Amp IP box and an Output drop-down after them. The feeder is the number of the multicore, loom or bundle cable. The way is a digit or a short piece of text. Each box takes up to six characters. A space at the start or the end is dropped. They are notes for the crew, decided before the build. The app does not count feeders or ways, does not warn about a repeat or a gap, does not check them and does not work out a length or a load. There is no copy down and no range fill: type the value for each row.

A single digit shows on a colour chip that follows the resistor code: 1 brown, 2 red, 3 orange, 4 yellow, 5 green, 6 blue, 7 violet, 8 grey, 9 white (with a thin dark outline) and 0 black. The printed pocket card, the PDF and the image show the same chips, in colour, with the digit on each so it still reads on a black and white print. Any other text, such as L12-04 or A, prints as plain text with no chip. A value too wide for its column is cut with an ellipsis on the printed card, so keep it short. The Feeder column always prints, and so does the Way column except on an array of L1, L1D, L2 or L2D enclosures. When nothing is typed they print as empty boxes with a thin black outline, so you can fill them in with a pencil. The card table has no Site column. The array's own top and bottom site are in the facts above it.

For a 12 box array you might give boxes 1 to 3 feeder 1 way 1, boxes 4 to 6 feeder 1 way 2, boxes 7 to 9 feeder 2 way 1 and boxes 10 to 12 feeder 2 way 2. Or give all twelve feeder 1 with ways 1 to 4 in threes. Both are only what you type. An L1, L1D, L2 or L2D array takes a feeder and no way, so its card has no Way column. A way saved in an older file stays in the file and is not shown or printed.

Two more boxes, Amp IP and Output, can follow Way on every enclosure row. They are off until you tick Show Amp IP and Output on the cards in Settings. Turning the tick off hides them and keeps what you typed. Like Feeder and Way, they are notes for the crew.

The Output is a drop-down. It holds blank, A, B, C, D, AB, CD, ABC, BCD and ABCD, in that order. A blank shows nothing.

The Amp IP is a short number, not a full address. Type one number from 1 to 254, such as 12, or two joined by a point, such as 1.12, for the subnet and the device. 254.254 is the largest. A leading zero is kept as you type it, so 007 prints as 007, and 123.100 prints as 123.100. The app does not check the number against a network, does not look for a repeat or a gap, and does not count them. The box holds up to 15 characters so that a full address such as 192.168.1.12 can be pasted and seen, but it turns red, because only the short form is used. The same happens to 0, 255, a part of 0, two points in a row, a comma, a space or a letter. A red box keeps what you typed and counts as blank: it prints empty and is saved empty. The message is listed under the table of the card, one line for each red box, and stays until the box is fixed. A start such as 12. is not judged while you are typing and turns red when you leave the box.

The Amp IP and Output group in Settings also has a tick, Show the Amp IP prefix on the cards, and a box that starts as 192.168. The box takes up to 16 letters, digits, points, hyphens and colons, and a subnet such as 192.168.1. is fine. A key that is not allowed is not taken. When the tick is on, the printed card puts the prefix in smaller type in front of each Amp IP, so 1.12 reads 192.168.1.12. The prefix is saved in the file. Where a row has no room for both, the prefix is left off that row first, and the typed number is never cut. The card on the screen keeps the short number in its box, shows the full text when you hold the pointer over it, and says under the table what the printed cards will put in front.

The printed pocket card, the PDF and the image show the Amp IP and Output columns after Way only when they are ticked in Settings and the file has an Amp IP or an Output typed for an array that is shown. Then every card has them, and a blank cell is left empty, with no pencil box and no colour. They are shaded with the rest of the row. A sheet with nothing typed prints as it did before. The two columns take room from Type, which can leave a long type name cut with an ellipsis in a table that also has Panflex and Angle. The screen card is wider than it was, so the table fits without a scroll.

The patch is saved with the file. An Issued file cannot change it, or the prefix, so type them before the revision is issued. A file saved before the Amp IP and Output were added opens with them blank and both ticks off. A file saved with an Amp IP or an Output typed, before the tick existed, opens with the columns shown. Deleting an array and restoring it keeps its patch. Update from PDF keeps an array's patch row for row, Amp IP and Output included, while the array of the same name has the same number of enclosures. When the number differs, that array's patch is cleared and the list of differences says so. The patch does not appear on the rigging summary, the rigging plot or the DXF.

## Choose what to print

Each card has a Print this array checkbox. Unticked arrays are left out of the printout, the images and the pickups and fixation positions on the rigging page. The choice is saved with the file.

Each card also has an Include on rigging plot checkbox. It is ticked to begin with. An array that is not ticked is not drawn on the plot, is not numbered, is not in its table, and is not in the DXF, and the pickup numbers close up over the gap. The two choices are separate: unticking Print this array does not take the array off the plot, and unticking Include on rigging plot does not take its card off the printout. On a card that stands for a mirrored pair, the tick decides for both arrays. If no array is ticked, the plot has nothing to draw and the preview says so.

Beside the plot preview is Print rigging plot, also ticked to begin with. Untick it and the plot page is left out of the printout and the Download PDF, and the page numbers run on without a gap. The preview and Download DXF stay. It switches itself off, and cannot be ticked, while no array is on the plot. All of these choices are saved with the file.

In the same row are Show position and Show outlines. A new document starts with Show outlines ticked and Show position unticked. Show position draws a dot at the Position of each array. Show outlines draws the box of each array, with the corner lines of a stack. Untick either to take it off the plot when it crowds the labels. The pickups, their symbols, the numbers, the labels, the table, the axes and the scale stay where they were, and the key drops the entries for what you hid. The choice carries into the printout, Download PDF and the DXF.

On an Issued file, the print and plot choices and the plot symbols can be changed for this session. They are not saved. Print is off while no array is ticked.

## Print, download or save images

- Print / PDF opens your print window. Choose a printer, or Save as PDF.
- Download PDF makes the PDF in one click, with no print window.
- Save image on a card saves that array as a PNG. Download Images (the number is how many arrays are ticked) saves one for every ticked array. Your browser may ask whether to allow several downloads.
- Share PDF, and Share on a card, hand the PDF or that card's image to your device's share sheet, to send in a message or an email. Nothing goes anywhere until you pick where. If making the file takes a while, the app may ask you to press Share once more.
- Under the rigging plot, Print rigging plot and summary and Download rigging plot PDF output only the plot page and the rigging page, with no array cards. The rigging page still lists the pickups of the arrays ticked with Print this array. Save image, beside Download DXF, saves the plot as a PNG. It is laid out again when you press the button, so it has the same footer as the PDF and the same DRAFT mark.
- Before anything is made from an Issued sheet whose file is not saved as it stands, the app asks you to save the file first. This covers Print / PDF, Download PDF, Share PDF, the card and plot images, Download DXF and the tuning sheet. Continue makes it anyway. A Draft is made without the question. Ctrl+P cannot be asked, so the footer of the plot and the rigging page of that printout name the file and say (not saved) or (unsaved changes). The pocket cards say nothing about saving.

The PDF has four arrays on each A4 page, in the order of the report. Fold the page in half twice and each array is on its own A6 panel, small enough for a pocket, with dashed lines marking the folds. A panel holds an array of 18 enclosure rows with its motor load line, the carts row and the Panflex line, or 17 when a build level offset is typed, and a plain array of one model with no Panflex line holds 20. A typed additional weight costs no row, because the printed card does not carry it. An array of 21 rows or more always goes in a long column. An enclosure with two or four Panflex pairs counts as two or four rows. A card with no Carts row, because no model of the array has a size in Settings, holds one row more. An Issued sheet prints a status line, which takes about three rows. A long warning, a long frame name or a long title can take a row or two of that room. The fixation positions of a stacked array take about five rows and a gap, so a tall stack may move to a long column.

An array that is taller goes in a long column that runs the full height of the page. Two long columns share a page, which you fold once, and a dashed line down the middle shows where. The line is there even when a page holds only one column. Long pages come first, then the pages of four, then the rigging plot, drawn across the page, so turn the sheet to read it. The last page is the rigging summary and the small print, with a QR code at its foot that opens this app.

Every panel and column carries a header and a footer, so it still says what it is when folded. The top of the header is the show, the venue (Venue: and what you typed, or Venue not typed) and the date, in bold, each on a row of its own. The date is the show date when one is typed, then the revision date (written Revision date 23/10/2026), and otherwise it says Date not typed. The status, revision and revision date stand beside it, then the engineer and company that are filled in, with Approved by at the right of that line when it is typed. A Draft card does not print the word Draft there, only its revision, because the large DRAFT mark already says it; an Issued card prints Issued and its revision. The rigging summary keeps the full status, such as Draft Rev B. The footer of a pocket card has the time it was printed and the page number, with a credit line under it: no app version, no Soundvision version, no file name and no mark for saving. The pocket cards and the card images name no file: not the file you saved, and not the Soundvision project, except that the project stands in as the show in the title when no show is typed. The plot, the rigging page and the other sheets keep the app version, the Soundvision version and the file name in their footers. A Draft has a large DRAFT mark on every panel, on every page of the plot, on the rigging summary and on every image (the cards, the plot and the tuning sheet), and its DXF starts its notes with a DRAFT line. Set the status to Issued when the sheet is final.

An Issued sheet prints one line under the rigging summary tables and puts it in the DXF notes. The printed cards, card images and plot leave it out. It reads: This is an admin note that the design is good to build and no changes should be made. The approval may come from the production manager, the venue rigger or another department.

The card has no position row and no bottom site row, and the Build level offset row is there only when an offset is in use. The Edit box calls it the same.

## The rigging summary

The rigging summary is the last page, and it is also on screen below the plot. It lists what the report states and what you typed, as tables.

- Soundvision Array Pickup Points is the first table. Its Point column holds the rigging point number exactly as the rigging plot gives it, PA1, PA2 and so on, so a point on the plan can be found in the table. A pickup of an array that is not on the plot has no number, and its Point cell is left blank. The table lists the position number, X, Y and Z, the load of each pickup, and the Rating, which is the value written for the pickup's symbol (see Pickup symbols below). A rating the report's total array weight is over is red, with a warning sign before it. The Pickup column says Front or Rear for an array with two pickups, Left or Right when the report names them so, and Single for an array with one.
- A table of fixation positions follows, with array, fixation, X, Y and Z as the report prints them, when a printed array has any. A report with eight stacks has 32, so its rigging page is printed a little smaller to fit on one sheet.
- Rigging Point Static Loads appears when you have typed an additional weight. It lists every pickup of those arrays with the report's load, the weight and the two added together. A pickup whose load the report does not state shows a dash.
- Array weights gives the Soundvision Array Weight as its own item for every array with a pickup. When a weight is typed it adds the Additional weight and the Total weight, which is the array weight plus that weight.
- The heading of the summary has three rows: the status, show, venue and show date; then the Soundvision Z zero on a row of its own (Soundvision Z zero: and what you typed); then the system engineer and company (System engineer: Sam · Acme Audio), left out when neither is typed. The plot keeps its single line.
- If the System engineer box is empty when you open a report, or when you use Update from PDF, the app fills it with the author the report states, if it states one. A name you have typed is never replaced. A box you empty is filled again by the next Update from PDF.
- Bridge weights and Cable bridges and pickups appear when you have typed cable bridges (see Cable bridges).
- Auto cable picks and custom points appears when you have added any (see Auto cable picks and custom points).

Tick Motor patching in the rigging summary in Settings to add a control channel (Ch), a Feeder and a Way to each pickup of three tables: the array pickup points, the auto cable picks and custom points, and the cable bridges and pickups. Each takes up to 6 characters, and a single digit shows as a colour, as on the cards. Type them in the table on screen. They print on the summary and in the PDF, with empty boxes to write in where nothing is typed, and they are not on the plot or in the DXF. A value stays with its pickup when point numbers change. A mirrored cable pick or bridge has its own values on each side. With Copy changes to the mirror as I type ticked, a feeder or way typed on a mirrored cable pick or bridge pickup is also written to the matching one on the other side. Turning the tick off hides the columns and keeps what you typed. An Issued file cannot be changed.

With the tick on there is also a motor patch card, after the array cards on screen, in print, in the PDF and as an image. It lists each point with its control channel, point name, description, feeder and way. The points are in channel order, with 2 before 10, and those with no channel come last in point order. The description is the array name, with front or rear (or left or right) where it has two pickups, the bridge name with which pickup it is (Bridge A, pickup 1 of 2), or the notes of a custom point. It lists the points of the arrays chosen for printing and their mirrors. A list too long for a quarter of a page takes a half page column in print and in the PDF, as a tall array card does, and prints with the other long cards at the front. The app does not check for a channel used twice.

The rigging summary never changes what the report states. Its pickup table keeps the report's load. The sum of an additional weight to the report's figures is the one place the app adds loads, and it adds only what you typed. The header of the summary shows the file's status and revision.

On screen the summary lists every array and never cuts a name. The printed page and the PDF list only the arrays chosen for printing, plus the mirrors that their cards stand for, because mirrored arrays hang from different points. A name too long for its column in print loses its middle to an ellipsis, so the end of the name stays readable. A long list of bridges or points can have more rows than the one page holds. The app then shows a notice that the rigging summary has too many rows, and the PDF needs checking.

## The rigging plot

The rigging plot is under development and may include errors. Check it against the Soundvision report.

It sits below the cards on screen, and on the page before the rigging summary in print. It is a plan view of the arrays that are on the plot. Stage is at the bottom of the page and the audience at the top. House left is on the right of the page, as Soundvision shows it, and +X and +Y are marked from the origin. The origin is drawn with a dash-dot line and labelled with the note you typed in Soundvision Origin (P0). The grid is every 10 m unless you set another Grid size in Settings (1 to 100 m). The scale does not change, and a grid too fine to read at the scale is drawn at a multiple of it, as the Grid note under the plot says. The plot names the sides of the plan (House left, House right, Stage and Audience). For a show in the round, untick Show side labels on the rigging plot in Settings. The line X = 0, which is the Soundvision Y axis, is marked CL at both ends, and the key says what it is; untick Show CL on the plot in Settings to take both off. Above the first table the plot says that the X and Y values are measured from Soundvision origin and names what you typed in Soundvision Origin (P0), or ends there when nothing is typed.

### X axis

The crew often set out from a line they can find on site, such as a downstage edge. Press X axis under the plot, tick Show an X axis, then type where it is as Y from the Soundvision origin in metres (plus is towards the audience, minus away from it) and a label of up to 20 characters. A blank label prints as X axis. The line runs across the plot, parallel to the Soundvision X axis, with its label at the right hand end and in the key. A blank box, or a figure the app cannot read, draws no line. The button then reads X axis: not drawn, and if the line was to be the origin a message under the buttons says that X and Y are counted from the Soundvision origin.

Tick Use it as the origin for X and Y to count Y from that line. X is still measured from CL. The plot table, the rigging summary, the fixation table on a card and the DXF then give Y from the line, and the Y boxes of custom points and cable bridges show and take Y from it. Above the plot table it says, for example, X/Y are measured from DSE. Z and the heights do not change. The Soundvision origin is marked with a small cross and its label, and the DXF has 0,0 on your line. The venue stays where it is, and its move along Y is still the distance you move it. The saved file keeps Soundvision figures, so unticking it puts every figure back.

The scale is the largest standard ratio, from 1:50 to 1:2500, at which every array and the origin fit. If an array falls off the page at that scale, the page names it. A bar 100 mm long lets you check the scale with a ruler. For the right scale, print the file from Download PDF at 100 percent. The page also lists every point with its X and Y (a long list carries on over further pages, three tables to a page), and has a key and the small print. The key runs in two columns: the pickup symbols, each with how many of the points on the page use it under Qty, then the entries, the last of which is the dotted grid with its spacing, so the table has more room. The line between the two pickups that share the load of an array is magenta, heavier than the grey lines and dashed, so it still stands out on a black and white printer, and the outline of a cable bridge is dotted. Above 24 points the table continues on further pages. The credit line sits under the page footer.

The plot is drawn from the report and from what you type. It does not show shackles, slings, motors or any other rigging, and the pickup symbol is a nominal guide. It shows no heights, so the build level offset does not change it.

### Arrays on the plot

Each pickup has a circle with a cross, or the symbol you chose, centred on its X and Y, and a label with its number (PA1, PA2 and so on) and its motor load. A plain line joins the front and rear pickups of an array.

An array with a pickup is a dashed box, drawn only once you type its pickup to max depth. The box is as wide and deep as the report's spatial dimensions, its rear edge sits that far behind the pickup, and it turns by the azimuth. Until the depth is typed the array has no box, only its pickups and, if shown, its Position dot, and a line under the plot names the arrays that still need it.

An array with no pickup is drawn as a solid box. The Position is the middle of the front edge and the box runs back from there. It has no number. The report does not say what holds it up. It may hang from something the report does not describe, or stand on a tripod, a yoke bracket or another item. Any array the report does not mark as stacked is drawn this way, whatever the report says about its mounting. An array standing on the ground is a solid box with its corners joined by two thin lines, so it cannot be mistaken for an array with no pickup. It has no pickup, no number and no row in the table. The plot leaves an array off only when the report gives no Position, spatial dimensions or azimuth for it, and it then names that array under the plot.

Each array is labelled with its name, then Total with the total weight the report states, then Spacing with the distance between its two pickups, for example Total 1332.6 kg and Spacing 1.01 m. An array with no pickups, a stack or an array whose support the report does not state, is labelled with its name alone, because its weight is not a pickup load. The Total line is left out when the report states no total, and the Spacing line when the array has fewer than two pickups. The spacing is worked out from the X and Y positions in the report, as a distance on the plan, and ignores height. It is also in the table, on the front row of each array that has both pickups.

Stacks often stand under other arrays, so the labels of a crowded row are placed to keep clear of each other, with a thin line to the box when one has to sit further away. On a busy plan a few labels may still touch a line, so check it against the report.

Pickups are numbered in rows from the audience end to the stage end, and from house left to house right inside a row. An array joins a row when its Position Y is within 1 m of the first array in that row. The front pickup of an array has the lower number. When the report names the two pickups left and right, the app says Left and Right everywhere, and the left pickup has the lower number.

### Pickup symbols

Each pickup is drawn as one of four symbols: a square, a circle, a triangle or a diamond, each with a cross. The circle is the default. Choose another in the card's Edit box, under Plot symbol. An array with a front and a rear pickup has one choice for each. All the symbols are the same size.

Each shape has a value written for it, to start with 2 t for the square, 1 t for the circle, 0.5 t for the triangle and 0.25 t for the diamond. In Settings, under Rigging plot and Symbols, you can change any of them, for example to 1.5 t, up to 12 characters. A blank field goes back to the usual value, and Reset the symbols to the usual values puts all four back. The value is the same for every pickup that uses the shape. A value nobody typed prints with def. beside it on the plot, so a rating the app started with is never read as one you chose. The rigging summary prints the value alone. It shows in the Symbol column of the table, in the key and in the list of shapes on each card, and it is kept in the saved file. It is the planned rating of the pickup, and any shape can be picked for any array.

The app compares the report's total array weight with the rating of each pickup. If the weight is over the rating of a front, rear or single pickup, the rigging summary shows that pickup's Rating in red with a warning sign, and leaves the load as it is. The plot puts a ! after the load in the Load column of its table, and adds one sentence saying what the ! means and which array weights it compared. The DXF lists the flagged points in its notes, with the plot's sentence. The rating is read from the value in two forms only, a number with a t, such as 1 t or 0.5 t, or a number with kg, such as 500 kg. Capital letters and the space do not matter. A value in any other form gives no mark, and the rigging summary says which values it could not read. Additional weights you type are not counted: the comparison uses the report's own array weight. A pickup whose array has no weight in the report is listed as not compared. The mark is a design guide to help you plan the rig. It is not a check of the rig and it is not a working load limit.

A mirror image that shares a card with its partner has the same symbols as that card. Update from PDF keeps a symbol when the array of the same name still has the same pickup, and tells you about any it cannot keep, which go back to 1 t.

### Label prefixes

The letters in front of each point's number are set in Settings, under Label prefixes: Array pickups (PA), Auto cable picks (CP), Cable bridges (CB) and Custom points (C). Each is 1 to 4 letters or digits. The new prefix is used on the plot, in every table, in the DXF and in the PDF at once. A warning shows when two kinds share one, but it does not stop you.

### Venue under the plot

Under the plot preview, in the row with Soundvision Origin (P0) and Download DXF, is the Venue button. It opens the Venue under the plot box. The box takes the text file that SU4SV writes, the SketchUp to Soundvision converter, and draws the venue as a pale grey line drawing under the plot. The venue lines are a design and visual guide for the crew on site, who may have no venue drawing to hand. The Soundvision plan governs. If you need anything more, export the DXF and add it to another plot. Choose Import venue and pick the file. It must be in metres. The app says how many lines and layers it kept, and how many lines it could not read. Choose Replace venue to use another file, or Remove venue to take it away again. A file holds one venue.

Only the plan is kept. Every face in the model becomes lines, lines that are drawn twice are kept once, and the height is dropped, except that it picks the shade: the lowest parts are the darkest grey and the highest the lightest. All the lines are the same thin weight. Keep the SketchUp model basic, because the seats and everything else in the file are kept. A model with more than 60,000 lines after duplicates are removed, more than 300 layers, or a file over 8 MB is refused with a message. Simplify the model in SketchUp and export it again.

The venue never changes the plot. The scale and the page come from the arrays and the origin only, so a venue much bigger than the arrays is cut at the edge of the plot, and a small one does not make the plot any bigger. The coordinates in the file are used as they are, because SU4SV writes them in the same axes as Soundvision, with the origin of the Soundvision report at 0,0. If the zero of your model is somewhere else, type a figure in Move venue along Y (m), in the same box. A positive figure moves the venue up the plot, towards the audience, and a negative one towards the stage. It moves the venue only, in the preview, the printout, the PDF and the DXF. The origin label on the plot does not mention the move. The note about the venue does. The arrays, the pickups and the X and Y in the tables stay as the report gives them. The figure is saved with the file, and Replace venue starts again with none.

The layers of the file are SketchUp layers, and each has a tick under Layers to show. The button reads Venue until a venue is imported, and then says how many layers are on, for example Venue: 2 of 3 layers on. Every layer is on when a venue is imported, because the names are not the same in every model. Untick the ones you do not want, such as roof trusses that cover the arrays. Which layers are on is kept with the file. The converted lines are kept in the saved file too, not the original text, and Update from PDF keeps them. The box opens in an Issued file so you can look at it, but its buttons and ticks are switched off.

The plot prints no note about the venue. When the venue is included in the DXF, the DXF notes say that the venue lines are a design and visual guide for crew on site and that the Soundvision origin governs. They also say how many layers are on, with their names when there are no more than three and the names are short, whether the venue has been moved, that the shade follows height and darker is lower, and that it is not a clearance drawing.

Beside Download DXF, once a venue is imported, is an Include venue in the DXF tick, off to start with. The tick is not saved with the file. When it is on, the DXF carries the layers that are shown, every line of them and not only the part inside the plot page. Each SketchUp layer is a DXF layer of its own, named VENUE_ and the SketchUp layer name, so you can switch them off in your CAD program. The greys follow the height, and the height itself is not kept.

### Auto cable picks and custom points

Under the plot preview, beside the Venue button, are the Auto cable picks, Custom points and Cable bridges buttons. Each opens a box. Once a box holds points, its button says how many. Both point boxes open in an Issued file so you can read them, but nothing in them can be changed.

An auto cable pick is an extra rigging point, placed where two lines cross. In the Auto cable picks box choose Add auto cable pick, then a line in each of the two drop-downs. A line can be a pair of pickups, such as PA1 and PA2, which gives the line through both, or a single pickup, which gives the line through it along its array's azimuth. The pick is numbered CP1, CP2 and so on, with the prefix from Settings, and drawn on the plot with faint dashed lines back to the pickups it was found from. The box says where it lands, or why it cannot be placed, for example when the two lines do not cross. It starts with the 0.5 t symbol, and you can choose another. Tick Mirror to place the same pick again at minus X, on the other side of the plan, with the next number. When the report is updated from a newer PDF, the picks follow their arrays. A line whose array or pickups are gone is cleared and listed with the other changes, and the pick is not placed until you choose that line again.

A custom point is a rigging point of your own. In the Custom points box choose Add custom point and type its name, X and Y in metres from the Soundvision origin, the symbol, a weight and notes. The name is its label on the plot. A point with no name is labelled C1, C2 and so on, with the prefix set in Settings. Z is a height in metres from the Soundvision zero, with no build level offset taken off. It is shown in the plot's table and in the DXF, where the point sits at that height, and it never changes a load. The box warns if a name is the same as another label on the plot, such as PA1 or CB2, and the summary says so in the point's notes. It does not stop you.

The weight of an auto cable pick or a custom point is printed beside its label and in the tables. It is never added to a pickup load or an array total. The plot's table lists the points after the pickups, and the rigging summary has a table of its own, Auto cable picks and custom points, with what each pick was made from, its symbol, weight, X, Y, Z and notes. The notes appear only in that table.

### Cable bridges

A cable bridge carries cable runs between array pickups. It is not for lighting or video. The Cable bridges button counts each bridge and its mirror, so one bridge with Mirror ticked reads 2.

Choose Add cable bridge and type where its first end is: Point 1 X and Y in metres from the Soundvision origin, and a Z height if you want one. Then type the length (3 m to start with) and the azimuth (90 to start with). The azimuth reads like an array's, in degrees clockwise from +Y, so 0 runs towards +Y and 90 towards +X. The second end of the bridge is worked out from those. The dark outline is centred on the line between the two ends. Its width starts at 0.3 m and cannot be under 0.2 m. Point 2 rise above point 1 is how far the second end sits above the first, so a tilt can be shown. Z is for heights and tilt only and never changes a load. Bridges are lettered A, B, C in the order of the list, and a mirror takes the next letter. A blank azimuth or width reads as its starting value, and the box says so beside the field. A blank Point 1 Z height means no height was typed: the box says heights are not typed, and the Z column of the tables says not typed.

A bridge starts with two pickups, one at each end. Add pickup spreads the pickups evenly along it. The button stops when they would be closer than 1 m along the plan, so a 3 m bridge takes four. Remove pickup takes away the last pickup that is not an end one. The pickups are labelled CB1, CB2 and so on in one series across the whole show, bridge by bridge, with the prefix from Settings. A mirrored bridge takes the next numbers. A pickup cannot have a name of its own. If you shorten the length so that the pickups would be under 1 m apart, pickups are taken off the end to fit and a note under the length says how many. The symbol starts at 0.5 t and applies to every pickup of the bridge.

Type the bridge and cable weight in kilograms. The app shares it over the pickups with simple maths, treating the bridge as a continuous beam with equal spans on rigid supports, then adds each pickup's additional weight, which is where to put the cable drop. Every one of those figures is a guide with a star, and you must check it. Real loads change with motor trims, stiffness and where the cable sits. A bridge load is not added to an array's load or total.

The load of each pickup is on the plot, in the plot's table and in the rigging summary's Cable bridges and pickups table, which has these columns: Point, Bridge (with its tilt, when it has one), X, Y, Z, Load and Rating (symbol, Settings), which is the value written for the bridge's symbol. Y is counted from your X axis when that is the origin, and Z reads not typed when you typed no height. The share and the additional weight of each pickup are in the cable bridge box. Loads are shown in whole kilograms, so they need not add to the typed weight. The plot does not print the weight of the bridge itself. The rigging summary has a Bridge weights table straight under Array weights, with the number of pickups, the plan length in metres (with a star, or a dash when the bridge has none or is not placed) and the bridge and cable run weight of each bridge, and no total. A mirror twin is named in smaller grey type in the first table. When a bridge is listed, the small print of the rigging summary gains a Cable bridges paragraph.

A bridge with no X and Y, no length, or pickups closer than 1 m is not placed, and the box and the summary say why. A figure that is typed and wrong, such as an azimuth of 400, a width of 0.1 or a length of .5, is not read as the starting value. The bridge is not placed, the box says which figure to check, and the file keeps the figure as you typed it. With a blank or wrong length, Add pickup is off. If two points on the plot end up with the same label, for instance a prefix of PA, which gives PA1 as an array pickup has, the box warns you. When a plot cannot fit every bridge, the ones left off are named beside the arrays that are left off. Tick Mirror to place the same bridge at minus X, with the azimuth turned over and the next bridge letter. It keeps the additional weights. Bridges alone draw no plot. Removing a bridge, or a pickup that has a weight typed, asks you first. The box opens in an Issued file to be read, and nothing in it can be changed.

### Download DXF

Under the plot on screen is a Download DXF button. It saves the same plot as a DXF file that CAD programs open. The units are millimetres at full size (1:1), and the app says so beside the button and inside the file. The origin of the Soundvision report is 0,0, +X is towards house left and +Y is towards the audience, so every coordinate is the report's figure in metres times 1000. A 1.2 m wide array is 1200 units wide. When you bring the file into your CAD program, choose millimetres if it asks.

The file has the same arrays, pickups, labels and axes as the plot, drawn on separate layers: ARRAYS for arrays with pickups, ARRAYS_NO_PICKUP, STACKS and STACK_DIAGONALS, POSITIONS, PICKUPS, PICKUP_LINKS, CABLE_PICKS, CABLE_PICK_LINES, CUSTOM_POINTS, CABLE_BRIDGES for the outlines of cable bridges, CABLE_BRIDGE_PICKUPS for their pickup symbols, LABELS and LEADERS, ORIGIN, AXIS_X and AXIS_Y, SIDES and NOTES. Pickup symbols are 250 mm across. Labels are plain text with no formatting, placed where the plot page puts them and sized so they read at the scale of the plot page, so at a different scale in your CAD program you may want to resize them.

Cable bridge outlines and pickup symbols are drawn at their real height in millimetres: the first end at the Z height you typed, the second end at that plus the Z offset, and each pickup at its own height along the way. Everything else, and every label, stays at height 0. A cable bridge left off the plot because it does not fit is left out of the DXF too, and a note names it. The notes under the drawing give the status and revision, the unit, the origin, the value written for each symbol and the small print of the plot page, all as text.

The DXF has no scale bar, because it is already full size. It is a design aid and not a definitive CAD drawing. Check every figure against the Soundvision report.

## Settings

The Settings button opens a box with the choices that belong to the whole job and not to one card. Escape or Close shuts it. An Issued file shows all of it but cannot change it. The choices are in five sections. Cards is open to start with, and choosing a section's name opens or folds it.

- Cards: the sizes of the carts, one field for each type of enclosure in the report, and a button to bring back the usual sizes. Leave a field blank to keep that type as one block, which is then not counted.
- Patching: the tick that adds Ch, Feeder and Way to the pickups in the rigging summary and the motor patch card (off for a new sheet), the tick that shows Amp IP and Output on the cards (off for a new sheet), the tick that prints a prefix before each Amp IP on the cards, and the text of the prefix.
- Mirrored arrays: the tick that copies changes to the mirror as you type, and the tick that shows the exact mirror images too.
- Rigging plot: the Grid size, the tick for the side labels, the tick for CL (on to start with), the Label prefixes and the four Symbols with the value written for each. This section also starts open when two label prefixes are the same.
- Logo: the picture printed on the cards and the plot.

The Soundvision Origin (P0) note, the Soundvision Z zero and the venue are not in Settings. They are in the row under the rigging plot preview, with Print rigging plot and Download DXF.

## Tuning sheet

The Tuning button, just before Settings, opens a table of what the report states for each array: its delay, gain, Autofilter, LF Contour, LF polar pattern (for example Cardioid) and zoom. It is an extra for the system tech and not part of the sheet the crew prints. Under a figure, a smaller line gives the delay or gain of each Soundvision group the array sits in, for example `SUBS: 6 ms`. The array's own figure comes first. The table has every array that is not deleted, mirror images included, and the first column stays in view when you scroll sideways. The FIR and air figures are not read. A blank cell means the report states nothing the app could read for it. A figure the app does not understand, such as a comma for the decimal point, a plus sign or a note after the unit, is left blank and not guessed. A file saved before the app read the LF polar pattern says so under the table: use Update from PDF with the same report to read it.

Download PDF and Save image in the same box save this table on its own, as a landscape A4 PDF or a PNG, named after the show followed by Tuning sheet. The table is never part of the main PDF, the printout or the card images. The box only shows, so an Issued file opens it the same way. A file saved before the app read tuning has no values yet, and the box says so. Choose Update from PDF with the same report to read them. That also brings back any array you deleted, because an update restores every array the new PDF has. On a read-only file, create a new revision first.

## Save your work

Save writes a file such as `2026-11-15 - Show name - Venue (Rev B 2026-11-20).arraysheet.json`. The name starts with the show date, then the show name and the venue as you typed them, and ends with the revision and the day it was saved. Anything left blank is left out. The PDF, the DXF and the tuning sheet are named the same way. The file holds what the PDF said and what you typed, so you can reopen it later without the PDF.

In Chrome and Edge on a computer, Save writes back to the same file, Save As picks a new one, and Recent lists your last files. In other browsers Save downloads a new file each time. In the installed app on a computer, double-clicking one of these files opens it. On Android you can share one of these files, or a Soundvision PDF, straight into the app. A file shared or sent to the app asks before it opens when you have unsaved changes or a restored copy waiting.

Files saved by an older version of the app open fine and are upgraded. A file saved by a newer version is refused, because an older copy would drop what it does not know about. Reload the app to get the new version, then open the file again. An older file that holds text this version does not accept, such as a line break in the venue, a cloud link with brackets or a very long name, opens with that text mended, and the app says what it changed. The names once typed for cable bridge pickups are not kept, and the app says how many. Before a file is saved, the app checks that it would open again, and says so if not, rather than writing a file that cannot be read.

While you have unsaved changes the app also keeps a copy in the browser and offers it back after a crash. That copy is a safety net. Save to a file to keep your work. If a restored copy holds a show date that is not a real one, it comes back with the date blank and the app says so. If the app cannot keep the copy, the unsaved note says why. A copy that cannot be read is kept, not deleted, and the app tells you.

## Status and revisions

Draft and Issued are the two statuses. A Draft is a first iteration, one option of many, or a plan that may change on the day. Issued means the design is good to build, with no changes, as approved by the relevant departments. An Issued file is read-only once saved, and opens read-only. You can still choose what to print, but nothing is saved. Choosing Issued asks you to confirm. The status is set by the person who made the sheet and is not a rigging approval.

The revision is free text of up to 20 characters, such as Rev 3 or Option 2. Revision date shows the day the revision was created. You cannot type it. It is set when you press Create new revision, it is printed beside the revision on every page, image and DXF, and nothing but a new revision changes it. A file made before this version has none. The date is set the first time a revision is typed on a file that has none, and when a file with no date is first saved as Issued, and it never changes after that, except when you press Create new revision. File and image names carry the revision date. If you save an Issued file with no revision or no Approved by, the app asks once, naming what is missing, and the printed sheet says No revision or Approver not stated.

Approved by and Date approved are two optional boxes beside the status and revision. Type a person or a department (up to 60 characters) and pick a date, and the sheet prints them as Approved by Sam Example, 23/10/2026 beside the status. You will find the line at the right of the details line in every pocket panel, under the heading of the rigging summary, on the rigging plot, in the DXF notes, on the card images, on the tuning sheet and under the show title on screen. Either box can be left blank. A Draft never prints an approval. The name and date stay in the boxes and in the saved file, and they print once the status is Issued. The app keeps what you typed and does not check it. An Issued file cannot change them. Create new revision starts a draft with both boxes blank.

If you print or download an Issued sheet from a file that is not saved as it stands, the app asks you to save first. See Print, download or save images.

To change an Issued file, press Create new revision. It starts a draft and never writes over the old file. It steps a number at the end of the revision by one (Rev 3 becomes Rev 4, Option 2 becomes Option 3) and one or two capital letters standing on their own by one, as letters go (Rev B becomes Rev C, and Z becomes AA). A blank revision becomes Rev A. If the app cannot tell what comes next, it leaves the revision as it was and asks you to type the new one in the Revision box. The revision date becomes today, and Approved by and its date are cleared.

A file saved by an earlier version as Approved, Issued or Superseded opens as Issued and read-only, with a notice, because there are only two statuses now. A file saved as Superseded also prints a line on every output, This revision was replaced by a newer one, until you create a new revision. An older revision letter such as B opens as Rev B. The offset for every array that older files held is gone: it is copied to each array that had none of its own, the app says how many, and no height changes. An offset typed as 1,5 or 0.3 m is written as 1.5 or 0.3, and one with more than two decimals, such as 0.125, is rounded to two and the app says how many. An additional weight typed on a mirror image that was not shown is now typed once, for both sides. If an older file held one only on the hidden side, it moves to the side that is shown, and the notice names each array and weight, because the loads and total weights on the sheet change. The same happens when you restore a deleted array or update from a newer PDF and a weight was typed on its partner meanwhile.

## A newer PDF arrives

With your file open, press Update from PDF and choose the newer report. The app lists exactly what differs. That includes what you typed for an array that is not in the new PDF, which is lost, and a mirror pair that splits or forms, with what happens to a weight typed for the pair. It also lists an auto cable pick that moves (CP1 was X, Y, now X, Y) and how far a position or azimuth moved, such as +0.25 m, -0.40 m or +10 degrees. When an array you typed for has gone and the new PDF has a new one with the same pickups and size, the list offers Treat the old name as the new one. The offer stays off until you tick it, and a read-only file cannot take it. Choose Update from new PDF or Keep as saved. If nothing differs, the app says so. On a read-only file the button only shows a message, such as Issued files are read-only. Create a new revision, then update. Press Create new revision first, then Update from PDF.

These stay with the arrays of the same name: your show details, build level offsets, print choices, titles, notes, pickup depths, plot symbols, additional weights, cable patches and venue. An additional weight stays with the same pickup, and one the new PDF cannot follow is dropped and listed. A cable patch stays while the array has the same number of enclosures, and is cleared and listed when it does not. A symbol stays when the array still has the same pickup and goes back to 1 t when it does not, and the list says so. An array you deleted comes back if the new PDF has it, and the list marks it as restored.

Cable bridges and custom points are kept as you typed them. Bridges do not count as a difference, so a PDF that is unchanged still says it matches this file, even when the sheet has bridges. When the PDF does differ, the list ends with a line saying how many bridges were kept as typed, to check against the new report.

## Install it and use it offline

In Chrome or Edge, use the install icon in the address bar. On Android, use Add to home screen. On iPhone, use Share, then Add to Home Screen. Open the app once with a signal, and after that it works with none, including opening a PDF.

When there is a new version the app shows Update available. Press Reload when it suits you. It never updates in the middle of an edit, and unsaved changes are offered back after the reload.

## What it reads, and what it does not

For each array the app takes the name, the groups it sits in, flown or stacked, the enclosure rows with their angle, site angle and heights, the Panflex setting, the bumper, motors and pickup positions, the fixation positions of a stack, the position, site, azimuth, size, bottom elevation, top site and bottom site, the total weight, the enclosure weight and the motor loads, and the mechanical warnings Soundvision prints. For the tuning sheet it also reads delay, gain, Autofilter, LF Contour, LF polar pattern and zoom. It does not read the FIR or air compensation figures.

The only figures the app works out are these.

- Heights, which are the report's Position Z and Bottom elevation minus the build level offset.
- The distance on the plan between an array's two pickups.
- The place of an auto cable pick, where two lines cross.
- An additional weight you type, added to that pickup's load and to its array's total weight, always shown as its own item.
- For a cable bridge you type, the positions, heights, length, tilt, the share of its typed weight that each pickup carries, and the total of each bridge in the Bridge weights table. These are guides with a star and are never added to an array's load or total.

The Panflex label, for example 90 On, is the sum of the two Panflex figures. It reads On when the wider side points to stage centre and Off when it points away. Some enclosures have more than one pair of figures in the report: an L1 has two and an L2 has four. The card gives each pair its own line and label, in the order the report prints them, and the rest of that enclosure's row, its feeder and way included, stays as one. A card with a label that says On or Off carries the line Panflex: On = On Stage, Off = Off Stage under its key, on the screen, the printed card, the PDF and the card images.

It does not check that a rig is safe. Soundvision's own warnings are passed through, and that is all. The rating mark is a design guide and not a check of the rig. When something cannot be read, the app says so and names the array. It never fills the gap with a guess. A report in pounds or feet is refused.

Read the [disclaimer](../DISCLAIMER.md). It is printed on the last page of every printout. The paragraph on cable bridges is printed only when a bridge is listed.

## Limits

- A PDF up to 30 MB and 400 pages, and a saved file up to 8 MB.
- Up to 500 arrays, with up to 200 enclosures, 8 pickups, 16 fixation positions and 50 warnings each.
- Up to 40 auto cable picks, 60 custom points and 20 cable bridges, each bridge with 2 to 50 pickups.
- A card title of 60 characters, a card note of 300, show notes of 500, a Soundvision Origin (P0) note of 100 and a cloud link of 100. A custom point name is up to 16 characters and its notes 60.
- A venue of 60,000 lines and 300 layers.
- Cart sizes of 1 to 24, for up to 100 types.
- A grid of 1 to 100 m, a symbol value of 12 characters and a label prefix of 4.
- The check limits and the limits past which a typed figure is not used are in the table under the number boxes.
