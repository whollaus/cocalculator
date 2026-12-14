# Percentage questions

These examples use the German number format. Variables and row references can take the place of the sample values.

| Input | Result |
| --- | --- |
| `20% von 80` | `16` |
| `20 Prozent von 80` | `16` |
| `20 sind wie viel Prozent von 80?` | `25 %` |
| `500 g sind wie viel Prozent von 2 kg?` | `25 %` |
| `von 80 auf 100 in Prozent` | `25 %` |
| `Prozentänderung von 100 auf 80` | `-20 %` |
| `100 sind 20% von was?` | `500` |
| `80 sind 20% weniger als was?` | `100` |
| `120 sind 20% mehr als was?` | `100` |
| `100 EUR mit 20% Rabatt` | `80,00 €` |
| `100 EUR mit 20% Aufschlag` | `120,00 €` |
| `80 EUR nach 20% Rabatt` | `100,00 €` |
| `120 EUR nach 20% Aufschlag` | `100,00 €` |
| `(20 / 80) in Prozent` | `25 %` |
| `0,25 als Prozent` | `25 %` |

Keywords are case-insensitive. `ist` and `sind`, `wie viel` and `wieviel` are
accepted; the final question mark is optional. Spell the percentage with `%`
or `Prozent`. The slash picker offers editable examples and Help explains the
difference between applying a discount (`mit`) and recovering its original
amount (`nach`).

## Calculation semantics

- A share is `part / whole`.
- A percentage change is `(new - old) / old`, using the signed original value
  as the denominator. A negative original amount therefore retains its sign;
  the engine does not silently substitute an absolute denominator.
- An original amount is `part / rate`.
- Discount/surcharge application multiplies the original amount by `1 - rate`
  or `1 + rate`. Reverse questions divide the final amount by that factor.
- `in Prozent` or `als Prozent` displays a dimensionless ratio as a percentage;
  an existing percentage is not scaled a second time.
- Compatible units are normalized for comparison. EUR/USD conversion and
  comparisons between incompatible dimensions are rejected.

`von` has multiplication precedence in the percentage-value expression:
`20% von 80 + 4` is `20`, while `20% von (80 + 4)` is `16,8`.
Existing symbolic percentage calculations retain their behavior.

Zero denominators, impossible reverse questions and missing percentage markers
produce the ordinary calculation tooltip hint. They do not show error text in
the results column. The engine does not infer arbitrary prose or fiscal rules.
