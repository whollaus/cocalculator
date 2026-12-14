# Tables and trackers

A table cell can hold a label and still share its spelling with a variable elsewhere on the sheet. Use an equals sign at the start of the cell when you want a calculation. Here is how that works with a tracker named `test`:

| Enter in a data cell | What the cell displays | Effect on the column total |
| --- | --- | --- |
| `test` | The word **test**, even if the tracker changes | Text contributes nothing |
| `=test` | The tracker's current value and unit | Contributes the tracker value |
| `8` | **8** | Contributes 8 |
| `=8 + 5` | **13** | Contributes 13 |

To try it, add a tracker named `test` that counts completed days. Check one day. Insert a table and put `test` in the first column and `=test` in the second. Checking a second day updates only the second cell and its column total. A column containing only labels has no numeric sum. Keep quantities with incompatible units in separate columns.

For a custom unit, enter its singular and plural forms in the tracker settings. With `Runde` and `Runden`, a total of one displays as **1 Runde**, and a total of two as **2 Runden**. Formulas use the same units as the tracker.

Ordinary calculation rows use the usual variable syntax. For example, enter `amount = 8 + 5` on one line and `amount * 2` on the next. To use the same variable in a table cell, enter `=amount * 2`.
