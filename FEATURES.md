# CoCalculator 1.0 features

**English** · [Deutsch](docs/features.de.md)

## Calculations

![Website estimate with an editable hourly rate, a cost breakdown and a payment schedule](screenshots/estimate.jpg)

| Task | What you can do |
| --- | --- |
| Calculate line by line | Use decimal arithmetic, parentheses, powers, numeric functions and percentages. Mix calculations with explanatory text and trailing comments. |
| Reuse a result | Assign a name with `amount = 8 + 5` and use `amount` on a later line. Insert a live reference to a specific row or a named value from another area. Jump to the source, or use F2 to rename a variable and its bound uses together. |
| Find a value | Open **Variables & results** in the sheet menu to search by variable name, area title, value or formula and jump to the defining row. Both tabs follow sheet area and row order. In multi-area sheets, the second column shows the area title. Click a variable row to copy its name for use in a formula. In sheets with multiple areas, names such as `c1.price` and `c2.price` show how to reference each variable. The **Results** tab lists unnamed calculations. Click a row to copy the displayed result or use **Go to row** to open its calculation. |
| Total a selection or a section | Select several rows for a temporary sum, insert subtotals and grand totals, or use inline tags to total or average matching rows. |
| Convert and round | Work with currencies, lengths, areas, volumes, temperatures, time, data sizes, energy and rates. Round to a number of decimal places or a fixed step such as five cents or 15 minutes. |
| Work with dates | Add calendar months or workdays, count days between dates, find the weekday or ISO week, and calculate working hours. Workday calculations use Monday through Friday. |
| Make a decision | Compare numbers, quantities or text and use `if … then … else` or `wenn … dann … sonst` to return a value or a message. |

Worked examples cover [percentages](docs/percentages.md), [rounding](docs/rounding.md), [units and calendar calculations](docs/units-calendar.md), [workdays](docs/workdays.md), [currency conversion](docs/currency-conversion.md) and [conditions](docs/conditionals.md).

## Notes and sheet layout

- Arrange calculation areas beside or below one another, or switch between them with tabs. Each area can have a name, notes and a total.
- Use headings and a clickable table of contents to navigate a long sheet. Add lists, checklists, quotes, collapsible callouts, footnotes and syntax-highlighted code blocks.
- Format selected text, color rows, and attach notes to an area, a row or a passage. Link to a website or insert a reference to a Nextcloud file.
- Hover over a row number to reveal a plus on an empty row or a three-dot menu on a row with content. On the final empty row, hovering anywhere in the row also reveals the plus. Moving the caret to any empty row reveals its plus for keyboard use. On touchscreens, tap the row number to open its menu. Press Tab from an empty row to focus the button. Search for a sheet variable to insert its name on that row. Variables from other areas include the area alias, such as `c2.price`.
- Empty rows offer new elements and templates. On populated rows, the menu offers row actions and commands that can insert at the cursor. Table data rows also support inserting sheet variables in a cell. Open the menu with `/`, the plus button or a row number. Click a section heading to collapse or expand it. The menu remembers your choices for your account in this browser when you reload or open another sheet. After **Totals & row references**, **Mathematical functions** offers six categories. Each opens its own list of example calculations. You can also search for an example directly. Under **Variables & values**, create a variable directly. When the sheet has variables, **Variables** lists names from this area and other areas. **Current values** and **Dynamic placeholders** each open their own list. Search also finds entries in collapsed sections. Under **Row actions**, insert a table row above or below a data row, below a header or before the totals. Search for “calculate VAT” to insert an example calculation or “direct proportion” for a template with input fields.
- The plus and slash menus keep the search field visible while you scroll. Their shared toolbar lets you paste a row, insert an emoji, and add a row color or note, even on an empty row. Move, cut, copy and undo whole rows across areas. Copy a calculation area or sheet as text with its results.
- Give a numeric input field a unique label such as `price`. With a field value of 8, `price * 2` returns 16. Use `=price` in a table cell or `c1.price` from another area. Labels with spaces and reserved names such as units remain display labels. An explicit assignment takes precedence over a matching field label.
- Create personal calculation templates with labeled numeric input fields. Insert a template again to use another set of inputs in the same sheet.

## Interactive elements

![Lisbon travel budget with a donut chart of expenses, monthly savings and a progress bar](screenshots/charts.jpg)

| Element | What it does |
| --- | --- |
| Variable block | Choose **Variables & values** → **Variable block** on an empty row or type `/frontmatter`. Click the title or the variable icon to show actions for the entire block. Use **+** beside the title to add another block, **↵** to insert a paragraph below or the trash icon to delete the block. Use **+** below the list to add a single variable. Enter a name and a number such as `85`, a formula such as `price * 2` or text in double quotes such as `"Hello"`. Edit either field at any time. Changes save automatically. Click outside an empty row or press Escape to close it. Hover over a row or focus a field to see the formula result. On a touchscreen, tap the field. Press F2 to rename a variable in its formulas. Each block occupies one sheet row and remembers its title and collapsed state. Its variables remain available throughout the area, even when collapsed. |
| Table | Edit headings and cells, paste rows and columns, and total numeric cells in a footer. Adjust column widths, borders and cell colors. Plain text stays text. Prefix a formula or a variable reference with `=`. |
| Tracker | Record checkmarks or quantities in a calendar or a fixed list. Set an optional goal, inspect totals and streaks, and use the results in formulas and charts. Custom units can have separate singular and plural forms. |
| Counter | Set the starting value and step. Increment by a whole or fractional amount, or use a negative step to count down. |
| Timer | Start and stop elapsed-time tracking. A running timer continues across reloads. Reference its result in a calculation or chart. |
| Progress bar | Display progress from a variable or adjust a bar manually with a slider. |
| Chart | Compare values, show shares, track progress toward a target or plot a tracker trend. Choose sources such as trackers, timers, variables or table totals. Download PNG, SVG or CSV, or copy tab-separated data into a spreadsheet. |

For a worked example using the same tracker as text and as a formula, see [Tables and trackers](docs/tables-and-trackers.md).

## Files, sharing and recovery

![All sheets with recent files, color-coded rows, favorites and search filters](screenshots/sheets.jpg)

- Create, rename, duplicate, move, download and delete sheets. Organize them in folders, mark favorites and assign Nextcloud tags. Search also finds sheets beyond the current page of the sidebar.
- Open a recently modified file directly above the **All sheets** table. The row shows up to four files, newest first, regardless of the table sort order. Each file uses the same icon and background color as its table row. Encrypted sheets keep the default icon and neutral background. The row hides while you search or filter the overview.
- In the overview, choose **New** → **New sheet** to start a blank sheet or **New** → **New folder** to choose a parent folder and enter a folder name. **All sheets** → **Reload content** refreshes the list and clears the overview search and all filters. The sort order and sidebar search stay unchanged.
- Open **All sheets** below **New sheet** to see names, folders and modification dates together. Tags, status icons and the three-dot menu appear at the end of the **Name** column. Scroll down to load more sheets or search results automatically. Search sits next to **Favorites**, which loads any remaining favorites automatically. Browser Back, Forward and Reload restore the search, filters, favorites toggle and sort order for that visit. After opening a sheet, use Back to return to its row at the same scroll position and continue navigating with the keyboard. A new visit through the sidebar or a bookmark with `?view=all` starts with the default view. Sidebar search stays independent. It starts closed. Use the magnifying glass to toggle it or Escape to close it. This browser remembers your choice for your account. The search text is not saved.
- Select a column heading to sort, then select it again to reverse the order. Favorites stay at the top. Search by name or folder in the header. Select **Favorites** (the star on smaller screens) to show only favorite sheets.
- Rows show the assigned sheet color. Use **Contains** to find sheets with specific elements. Combine it with **Favorites** or **Modified** in the toolbar. Open **Filter** for tags, sheet color, folder, sharing, encryption and editing locks. On smaller screens, **Modified** and **Contains** also move into this menu. Selecting **Timer** and **Tracker** matches either element. Adding **Last 7 days** limits those matches to recently modified sheets. Remove a filter with its × button or use **Reset filters** to clear all active filters and keep your search.
- Element types, inline tags and the sheet lock are private inside encrypted sheets. You can still find these sheets with **Encrypted** or their Nextcloud file tags.
- Open sheets from Nextcloud Files and share them through its sharing sidebar. CoCalculator respects each recipient's file permissions. With Files Reminders enabled, you can also set a reminder for a sheet.
- Use a sheet lock to protect the layout while filling in a form. For confidential content, password encryption protects the saved sheet and its browser recovery draft. See [encrypted sheets](docs/encryption.md).
- Autosave uses file revisions. Independent row edits can merge automatically. When changes overlap, you can keep a separate copy, download your local work or open the server version.

## Startup and display

- Use the English or German interface on desktop or mobile. In **Settings** under **On startup**, choose **All sheets**, the last sheet, a new sheet or a specific sheet. Direct links still open the requested sheet. You can also choose whether to show line numbers and the Nextcloud header on each screen size. The sheet carries its own number format and time zone.

![Mobile view of a coffee workshop with ticket sales, costs and a preparation checklist](screenshots/mobile.jpg)
