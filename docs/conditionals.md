# Conditional calculations

Choose a value or a message according to a condition. Both of these forms can be used in a sheet.

```text
menge = 12
preis = 100 EUR
wenn(menge >= 10; preis * 90%; preis)
wenn menge >= 10 dann 10% sonst 0%
if menge >= 10 then "Rabatt" else "Normalpreis"
if menge = 12 then menge + 100
if menge >= 20 then 20% elseif menge >= 10 then 10% else 0%
```

`if(condition; yes; no)` and `wenn(condition; yes; no)` are equivalent. Natural
forms use matching `wenn … dann … sonst …` or `if … then … else …` keywords.
The final `else`/`sonst` or third function argument is optional. No match without
a fallback returns a typed empty result, which stays blank and is excluded from
totals and average denominators. It never silently becomes zero; provide a fallback
to use that result in later numeric arithmetic. Decisions can nest; use parentheses around a
natural conditional when combining its complete result with another expression.
Only the selected branch is evaluated, so an unknown variable, empty field or
division by zero in the other branch does not invalidate the decision. Both
branches must nevertheless parse. Values and dependencies are recalculated
normally after source changes; there is no cached result in the saved document.

`elseif condition then result` and `else if condition then result` add further
English branches; German uses `sonstwenn condition dann result` or
`sonst wenn condition dann result`. Chains are evaluated in order, stopping at the
first true condition without evaluating later conditions or unused results. Any
number of branches within the existing source, token and depth bounds is allowed,
with an optional final fallback. Use parentheses to explicitly group nested
decisions: an unparenthesized `else` belongs to the nearest inner `if`.
All written conditions and results must parse, including unused branches.

## Comparisons and logical conditions

| Expression | Result |
| --- | --- |
| `5 == 5` | Ja |
| `5 != 5` | Nein |
| `500 g < 1 kg` | Ja |
| `2 h >= 120 min` | Ja |
| `20 °C < 77 °F` | Ja |
| `heute < morgen` | Ja |
| `09:00 <= 10:00` | Ja |
| `25% > 20%` | Ja |
| `"Rabatt" == "Rabatt"` | Ja |

Supported comparisons: `=` or `==`, `!=`, `>`, `<`, `>=`, `<=`. `name = expression`
at the start of a row remains a variable definition. Inside expressions, including
conditions, `=` tests equality without assignment or mutation. Comparison operands must have compatible
types and units. Percentages compare with percentages, dates with dates and
clocks with clocks. Currency exchange is not implicit. Mixed calendar periods
and weekday labels do not have a directly comparable order. Text and boolean
values support `==` and `!=` only; text comparison is exact and case-sensitive.

Conditions require boolean values, not numeric truthiness. Use `wahr`/`falsch`
or `true`/`false`, a comparison or a variable/reference containing its result.
Local definitions retain precedence over built-in words. Results display as
`Ja`/`Nein`; copying or freezing them inserts parseable `true`/`false` source.

- AND: `und`, `and`, `&&`.
- OR: `oder`, `or`, `||`.
- Negation: `nicht (…)`, `not (…)`, `!(…)`.
- Arithmetic/unit conversion binds before comparisons, comparisons before AND,
  AND before OR. Parentheses explicitly group conditions.
- AND/OR short-circuit, evaluating the right side only when needed.
- Chained inequalities are unsupported; write `x >= 10 und x <= 20`.

## Text, totals and editing

Double-quoted text uses JSON string escaping (`\"` and `\\`). Text results are
single-line and can be empty. A quoted `//`, colon, tag, variable name, `form()`
or `@{row-id}` remains literal text, rather than a comment, label, tag, field,
variable or row reference. Copying/freezing text uses quoted source with escaping.
Ordinary unquoted prose remains a note.

Numbers returned by a conditional participate in totals under the existing
rules. Boolean and text results are excluded from automatic, subtotal and tag
aggregation; explicit numeric functions reject them. Numeric definitions remain
excluded to prevent double counting. Selected errors appear through the existing
tooltip behavior. Templates, variable suggestions and stable row references work
in conditions and both branches. Reference protection covers both branches even
when one is currently unused. Moving a row preserves its variable bindings;
changes to the type or text of its result are included in the move preview.

Help and `/wenn`, `/wenn-text`, `/elseif`, `/vergleich` provide editable examples.
