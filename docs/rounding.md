# Rounding to fixed steps

Choose a step for cash rounding, units of time or quantities. The examples below use a decimal comma.

| Source | Result |
| --- | --- |
| `1,03 EUR auf 0,05 EUR runden` | `1,05 €` |
| `83 min auf 15 min aufrunden` | `90 min` |
| `37 auf 10 abrunden` | `30` |
| `roundto(1,03 EUR; 0,05 EUR)` | `1,05 €` |
| `ceilto(1,38 h; 15 min)` | `1,5 h` |
| `floorto(152 cm; 0,1 m)` | `150 cm` |
| `roundto(-1,025; 0,05)` | `-1,05` |
| `round(12,345%; 2)` | `12,35 %` |
| `roundto(12,345%; 0,1%)` | `12,3 %` |

The function aliases `rundenauf`, `aufrundenauf` and `abrundenauf` are also
available. Natural wording applies to the complete expression to its left:
`5 + 5 auf 3 runden` gives `9`. Parenthesize the complete rounding expression
when using it inside another expression. Variables, stable references, fields,
templates, labels, tags and trailing comments retain their existing behavior.
Slash commands provide editable currency, time and downward-rounding examples.

## Semantics

- Divide the amount by a strictly positive step, round that quotient, then
  multiply by the step. All operations use the existing 34-digit Decimal engine.
- Nearest rounding uses half-away-from-zero ties. Upward means toward positive
  infinity, downward toward negative infinity; `ceilto(-1,02; 0,05)` is `-1`.
- A step without a unit uses the amount's displayed unit. A compatible step
  with a unit is converted first. Currency conversion is not inferred.
- Percentage steps without `%` mean percentage points. `round` now also rounds
  displayed percentage points, matching `ceil`/`floor`, rather than the raw
  ratio: rounding `12,345%` to two places returns `12,35%`.
- Dates, clocks and calendar months/years cannot be rounded this way. A
  temperature can use a numeric step in its own scale; temperature-valued steps
  are rejected because absolute temperature conversion is not interval conversion.
- Explicit rounding changes the value used by downstream variables, references,
  copies and totals. Normal display precision still only affects presentation.
