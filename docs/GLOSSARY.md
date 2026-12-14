# CoCalculator glossary

This glossary pairs English interface terms with their German equivalents and explains how each term is used in a sheet. The [translation catalog](../l10n/de.json) contains the full set of labels and messages.

## Domain Objects

| English domain term | German domain term | Meaning | Avoid / Not |
| --- | --- | --- | --- |
| Calculation sheet (`Sheet` in compact labels) | Rechenblatt (`Blatt`) | A versioned `.cocalc` document stored in Nextcloud Files containing calculations, notes, and layouts. | File, Document, Page, Note, Worksheet |
| Calculation area (`Area`) | Rechenbereich (`Bereich`) | One independent calculation/note container within a sheet, with its own header and optional layout split. | Section (reserved for `---` dividers), Container, Pane, Block |
| Section | Abschnitt | A horizontal `---` divider or collapsible Markdown heading group inside a calculation area. | Area, Container |
| Row | Zeile | A single numbered line inside a calculation area (calculation, note, variable definition, or module row). | Line item, Record, Entry |
| Label | Beschriftung | The editable text displayed on a sheet element. An optional field uses “Label (optional)” / “Beschriftung (optional)”. | Element title, Elementtitel |
| Result | Ergebnis | The derived calculated value displayed in the right-hand result gutter of a row. | Output, Answer, Value cell |
| Grand total | Gesamtsumme | The exact area sum shown in the optional footer row (`showTotal`) or via `total()`. | Sum, Footer sum, Overall total |
| Subtotal | Zwischensumme | An intermediate `subtotal()` aggregation row within an area. | Partial sum, Running total |
| Variable | Variable | A named definition (`name = expression`) that can be referenced within or across areas. | Constant, Alias, Symbol |
| Row reference | Zeilenbezug | A live `@{line-id}` reference bound to a stable row identifier in the same sheet. | Link, Pointer, Cell ref |
| Row note | Zeilenanmerkung | A Markdown annotation attached to a specific row ID (`lineNotes`). | Comment, Footnote, Line comment |
| Area note | Bereichsnotiz | A Markdown note attached to an entire calculation area (`container.note`). | Sheet note, Header note |
| Inline note | Anmerkung | A titled/described annotation attached to a selected text or expression range (`inlineNotes`). | Highlight, Tag, Tooltip note |
| Input field | Eingabefeld | A numeric interactive field embedded inline inside a template or calculation row. | Text box, Form slot |
| Template | Vorlage | A reusable calculation block inserted via the slash menu and managed in Settings. | Snippet, Macro, Preset |
| Local draft | Lokaler Entwurf | An unconfirmed local sheet snapshot stored in browser `localStorage` scoped by account and sheet identity. | Cache, Backup, Temp file |
| Tracker | Tracker | A habit/check-in module row (`HabitRow`) tracking daily or periodic completions. | Habit widget, Check grid |
| Counter | Zähler | An interactive increment/decrement module row (`CounterRow`) storing its value and step in source. | Tally, Stepper |
| Timer | Timer | A stopwatch/elapsed-time module row (`TimerRow`) storing accumulated time and optional start timestamp. | Clock, Chronometer |
| Progress bar | Fortschrittsbalken | A visual progress module row (`BarRow`) driven by a value, variable, row reference, or slider. | Meter, Gauge, Slider row |
| Chart | Diagramm | A visual comparison, ring, or trend chart row (`ChartRow`) bound to live sheet sources. | Graph, Plot |
| Table | Tabelle | A structured multi-column calculation table (`tabellenkopf`, `tabellenzeile`, `tabellensumme`). | Grid, Spreadsheet |
| Storage folder | Ordner für Rechenblätter | The personal Nextcloud Files folder configured in Settings (default `/CoCalculator`) where sheets are stored and listed. | Root directory, Workspace path |
| Folder | Ordner | A Nextcloud Files folder used to organize sheets. | Area |
| Favorite | Favorit | A sheet marked as a Nextcloud favorite for the current account. | Bookmark |
| File tag | Dateischlagwort | A Nextcloud tag assigned to the sheet file. | Inline tag |
| Inline tag | Inline-Tag | A `#tag` in row source used by tag calculations. | File tag |
| Callout | Infobox | A highlighted note block with a type such as `[!NOTE]`. | Dialog |
| Code block | Codeblock | A fenced block displaying source code. | Formula |
| Table of contents | Inhaltsverzeichnis | A list of links generated from headings. | Sidebar |
| Footnote | Fußnote | A reference in the text linked to its definition. | Row note |
| File reference | Dateiverweis | A reference to a Nextcloud file from a row. | Row reference |
| Placeholder | Platzhalter | A named insertion such as a date, time or user value offered by the editor. | Variable definition |
| Variables & results | Variablen & Ergebnisse | Sheet dialog with tabs for variable definitions and unnamed calculation results grouped by area. | Sheet settings |
| Markdown commands | Markdown-Befehle | Formatting commands available after typing `/` inside a row annotation. | Formula functions |
| Bar fill | Balkenfüllung | The progress bar percentage set by a number or a formula. | Counter step |
| Server version | Serverstand | The sheet contents and revision last confirmed by Nextcloud. | Local draft |

### Source strings for domain objects

Some objects appear in the interface as a plural heading, an action or a message. The two right-hand columns reproduce the corresponding catalog entries.

| Domain object | English source | German translation |
| --- | --- | --- |
| Calculation sheet | Calculation sheets | Rechenblätter |
| Calculation area | Calculation areas | Rechenbereiche |
| Result | Result: {value} | Ergebnis: {value} |
| Row reference | Insert row reference | Zeilenbezug einfügen |
| Inline note | Annotation | Anmerkung |
| Local draft | Local drafts | Lokale Entwürfe |
| Folder | Folders | Ordner |
| File tag | No matching file tags. | Keine passenden Dateischlagworte gefunden. |
| Inline tag | Tags in sheet | Tags im Blatt |
| File reference | Insert file | Datei einfügen |
| Placeholder | Placeholders | Platzhalter |
| Server version | Download own version and open server version | Eigene Fassung laden und Serverstand öffnen |

## User Actions & Statuses

| English UI Term | German UI Term (de) | Means | Avoid / Not |
| --- | --- | --- | --- |
| New sheet | Neues Blatt | Start a fresh empty calculation sheet (lazy-saved only once content exists). | Create file, Add note |
| New folder | Neuer Ordner | Create a subfolder inside the configured storage folder. | Add directory |
| Rename | Umbenennen | Change the sheet title / filename or folder name. | Edit title, Relabel |
| Move | Verschieben | Move a sheet or folder to another folder within the same Nextcloud storage. | Transfer, Relocate |
| Duplicate | Duplizieren | Create an independent copy of the sheet with remapped row and container IDs. | Clone, Copy file |
| Lock sheet | Blatt sperren | Switch a writable sheet into form-fill / protected mode (`fillMode`) to prevent accidental formula edits. | Freeze, Make read-only |
| Unlock sheet | Blatt entsperren | Return a locked sheet to full editing mode. | Unfreeze, Enable edit |
| Encrypt sheet | Blatt verschlüsseln | Wrap the sheet in password-protected `cocalculator-encrypted` format. | Password protect |
| Change password | Kennwort ändern | Rotate the encryption password of an unlocked encrypted sheet. | Reset key |
| Remove encryption | Verschlüsselung aufheben | Decrypt and save the sheet back as ordinary `.cocalc` JSON. | Decrypt permanently |
| Keep own version as new sheet | Eigene Fassung als neues Blatt | Save conflicting local edits as a new separate sheet file without overwriting the server file. | Overwrite, Force save |
| Download own version and open server version | Eigene Fassung laden und Serverstand öffnen | Export the conflicting local sheet as a `.cocalc` download and reload the confirmed server version. | Discard and reload |
| Restore drafts | Entwürfe wiederherstellen | Open the local draft recovery dialog from the navigation footer or banner. | Recover cache |
| Clear area | Bereich leeren | Remove all rows from a calculation area after confirmation. | Reset area, Wipe |
| Delete sheet | Blatt löschen | Move the `.cocalc` file to Nextcloud Trash / delete via WebDAV after confirmation. | Remove forever |
| Settings | Einstellungen | Open the personal CoCalculator Settings view from the navigation footer. | Preferences, Options |
| Details | Details | Open the Nextcloud Files detail sidebar for the current sheet. | Info, Properties |
| Share | Teilen | Open the sharing view in the Nextcloud Files sidebar for the current sheet. | Invite, Collaborate |
| A newer version of this sheet is available. | Für dieses Blatt ist eine neuere Fassung verfügbar. | Notice shown when an idle sheet detects a remote content change on the server. | Out of sync |
| Try saving again | Erneut speichern | Retry the current local revision after a temporary server lock. | Force save |
| Save as file | Als Datei sichern | Download the current sheet to the device. | Save to Nextcloud |
| Copy value to clipboard | Wert in Zwischenablage kopieren | Copy the calculated value to the clipboard. | Copy source |
| Insert row reference | Zeilenbezug einfügen | Insert a reference to a stable row ID. | Paste result |
| Pin to favorites | Zu den Favoriten hinzufügen | Mark the sheet as a Nextcloud favorite. | Pin row |
| Remove from favorites | Aus Favoriten entfernen | Clear the favorite flag for this account. | Delete |
| Manage tags | Schlagworte verwalten | Assign or remove Nextcloud file tags. | Edit inline tags |
| Open | Öffnen | Open a sheet or enter an encrypted sheet after entering its password. | Import |
| Save | Speichern | Commit the active edit or explicitly save the current sheet. | Upload |
| Cancel | Abbrechen | Leave a dialog without submitting its changes. | Delete |
| Close | Schließen | Dismiss a view or dialog. | Discard draft |
| Insert | Einfügen | Insert a module, template or text at the selected position. | Import |
| Preview | Vorschau | Display the result of a proposed edit before saving. | Example |
| Download | Herunterladen | Download the file from Nextcloud. | Save |
| Show in Files | In Dateien anzeigen | Open the sheet's location in Nextcloud Files. | Download |
| Search sheets | Blätter suchen | Filter the sheets shown in the navigation. | Search rows |
| Change sheet folder | Blattverzeichnis ändern | Choose the folder in which the current sheet is stored. | Rename |
| Sheet settings | Blatteinstellungen | Open appearance and protection settings for one sheet. | Settings |
| Create reminder | Erinnerung erstellen | Set a Nextcloud Files reminder for this sheet. | Schedule save |
| Remove reminder | Erinnerung entfernen | Clear the reminder attached to the sheet. | Delete sheet |
| View drafts | Entwürfe ansehen | Inspect the account's locally recoverable drafts. | Restore all |
| Discard draft | Entwurf verwerfen | Remove the selected local recovery copy after confirmation. | Delete sheet |
| Load new version | Neue Fassung laden | Load a confirmed newer revision from Nextcloud. | Restore draft |
| Try opening again | Erneut öffnen | Retry the requested stable file ID after a failed open. | New sheet |
| Enter password | Kennwort eingeben | Open the sheet's password prompt. | Change password |
| Go to row | Zur Zeile | Jump from the variable overview to the definition in its area. | Create variable |
| Edit progress bar | Fortschrittsbalken bearbeiten | Edit the label, fill and display value of an existing progress bar. | Edit chart |
| Add progress bar | Fortschrittsbalken hinzufügen | Add a progress bar to an area. | Insert chart |
| Edit template | Vorlage bearbeiten | Change a reusable template in Settings. | Edit sheet |

### Actions within areas and modules

| English source | German translation | Applies to |
| --- | --- | --- |
| Add calculation area | Bereich hinzufügen | Add a calculation surface to the open sheet. |
| Arrange calculation areas | Rechenbereiche anordnen | Change the layout of the sheet's areas. |
| Copy area with results | Bereich mit Ergebnissen kopieren | Copy an area's text together with calculated values. |
| Collapse section | Abschnitt einklappen | Fold the rows below a heading. |
| Rename variable | Variable umbenennen | Update a definition and its uses. |
| Move to another area | In anderen Bereich verschieben | Move the selected row to a different calculation area. |
| Insert qualified variable | Qualifizierte Variable einfügen | Reference a variable through its area alias. |
| Insert table header | Tabellenkopf einfügen | Add a header row to a table. |
| Insert table total | Tabellensumme einfügen | Insert the table's column totals. |
| Export chart | Diagramm exportieren | Open the chart export options. |
| Select sources | Quellen auswählen | Select the rows used to calculate a chart. |
| Start timer | Timer starten | Begin measuring elapsed time. |
| Stop timer | Timer stoppen | Store the elapsed time. |
| Edit counter value | Zählerstand bearbeiten | Change a counter's current value. |
| Mark as done | Als erledigt markieren | Check off a tracker entry. |
| Insert file | Datei einfügen | Insert a file reference into a row. |
| Insert template at the cursor | Vorlage an Cursor-Position einfügen | Insert a reusable block into the current area. |

### Personal settings

| English source | German translation | Applies to |
| --- | --- | --- |
| On startup | Beim Öffnen | Choose what to open when launching CoCalculator. |
| All sheets | Alle Blätter | Open the sheet overview. Direct links still open the requested sheet. |
| Show Nextcloud header | Nextcloud-Header anzeigen | Control visibility of the Nextcloud header on each screen size. |
| Desktop | Desktop | Header visibility on desktop screens. |
| Mobile | Mobil | Header visibility on mobile screens. |

## Source Text & Formula Compatibility

| Stored in the sheet | Behavior when the Nextcloud interface language changes |
| --- | --- |
| Source strings, free text, titles, user-defined variables and area aliases | Preserve the exact characters. A German variable such as `preis` keeps its name when the sheet opens in English. |
| Row, area and document IDs | Keep the same IDs and reference targets. `@{…}` resolves by row identity even when its displayed label changes. |
| Sheet settings | The saved number format governs decimal separators and numeric display. The sheet timezone governs calendar calculations. Both settings travel with the file. |
| Module source and metadata | Preserve function names, JSON property names, table contents, tags, units and stored date values. Translate visible action labels and help in the interface. |
| Calculated output | Derive values from source and sheet settings each time the sheet opens. |

The grammar accepts specific aliases. For example, `summe(1; 2)` and `sum(1; 2)` both return 3. `wenn wahr dann 2 sonst 3` and `if true then 2 else 3` both return 2. `heute` and `today` use the same calendar date. Use the standalone forms `subtotal()` for a subtotal and `total()` for an area total in both interface languages. Free-text calendar expressions such as `Tage bis 2026-12-10` retain their original wording.
