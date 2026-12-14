# Units, rates and calendar calculations

## Quantities and conversions

Use a number followed by its unit, with or without a space. `in` (or `to`)
converts a whole expression to a compatible unit:

| Input | Result |
| --- | --- |
| `1000m in cm` | `100.000 cm` |
| `2 kg + 500 g` | `2,5 kg` |
| `(2 m + 30 cm) in cm` | `230 cm` |
| `1 ha in m2` | `10.000 m²` |
| `1 m³ in l` | `1.000 l` |
| `3 cm * 3 cm` | `9 cm²` |
| `90 km / 2 h in m/s` | `12,5 m/s` |
| `50 EUR/h * 3 h` | `150,00 €` |
| `50 EUR pro Stunde * 3 Stunden` | `150,00 €` |
| `20 EUR/kg * 500 g` | `10,00 €` |
| `1 h 30 min in h` | `1,5 h` |
| `1 Stunde und 30 Minuten in h` | `1,5 h` |

Supported symbols:

- Length: `mm`, `cm`, `m`, `km`, `inch`/`Zoll`, `ft`, `yd`, `mi`.
- Mass: `mg`, `g`, `kg`, `t`, `lb`, `oz` (international avoirdupois).
- Area: `mm²`, `cm²`, `m²`, `km²`, `ha`, `inch²`, `ft²`, `yd²`; ASCII `2` suffixes are aliases.
- Volume: `ml`, `cl`, `dl`, `l`/`L`, `m³`, `inch³`, `ft³`, `yd³`; ASCII `3` suffixes are aliases.
- Temperature: `°C`/`Celsius`, `°F`/`Fahrenheit`, `K`/`Kelvin`.
- Data: `bit`, `B`, `kbit`, `Mbit`, `Gbit`, `Tbit`, `kB`/`KB`, `MB`, `GB`, `TB`; binary `Ki`/`Mi`/`Gi`/`Ti` prefixes for bit and byte.
- Energy: `J`, `kJ`, `MJ`, `Wh`, `kWh`, `MWh`; power: `W`, `kW`, `MW`.
- Fixed duration: `ms`, `s`, `min`, `h`, `Tage`/`Tag`/`d`, `Wochen`/`Woche`.
- Calendar periods: `Monate`/`Monat`, `Jahre`/`Jahr`.
- Existing currencies: `EUR`/`€`, `USD`, `CHF`, `GBP`.

German names such as Meter, Kilogramm, Liter, Sekunden and Stunden are accepted.
Case does not matter for spelled-out names or calculation keywords. Short data
and energy symbols retain standard casing: `MB` is byte and `Mb` is bit;
`mW` is not silently interpreted as `MW`. `plus` and
`minus` can replace `+` and `-`; `pro` can replace `/`, including in a conversion
target such as `120 EUR pro Stunde in EUR pro Minute`. Duration components can
use `und` instead of whitespace, e.g. `1 h und 30 min und 15 s`. These words
follow the same precedence as the corresponding symbolic operators. `und` is
only a conjunction between numeric duration components, not a general
addition operator for arbitrary text or quantities.
Addition, subtraction, sum, average, min and max normalize compatible units to
the first operand's unit. When years and months are added, different calendar
units are combined exactly in months to avoid repeating-decimal year fractions.
A rate has one supported numerator and denominator;
dimension cancellation is explicit. Unsupported derived units and incompatible
dimensions produce the ordinary tooltip hint, rather than an invented result.
Currency exchange uses explicit conversions and saved Frankfurter quotes; see
[currency conversion](currency-conversion.md). Currency addition does not implicitly
exchange amounts.

Metric factors and fixed durations follow the [NIST SI prefixes](https://www.nist.gov/pml/special-publication-811/nist-guide-si-chapter-4-two-classes-si-units-and-si-prefixes)
and [accepted non-SI units](https://www.nist.gov/pml/special-publication-811/nist-guide-si-chapter-5-units-outside-si).
Calculations retain the existing 34-digit decimal precision. Only displayed
currency amounts are rounded to two places; other quantities use the ordinary
eight-place display. Copying or freezing a reference uses the full source value.

### Additional unit examples

| Input | Result |
| --- | --- |
| `1 inch in cm` | `2,54 cm` |
| `5 ft 10 inch in cm` | `177,8 cm` |
| `1 lb in kg` | `0,45359237 kg` |
| `20 °C in °F` | `68 °F` |
| `32 °F in Celsius` | `0 °C` |
| `0 K in Celsius` | `-273,15 °C` |
| `1 GB in MB` | `1.000 MB` |
| `1 GiB in MiB` | `1.024 MiB` |
| `100 Mbit/s in MB/s` | `12,5 MB/s` |
| `1 GB / (100 Mbit/s) in s` | `80 s` |
| `2 kW * 3 h` | `6 kWh` |
| `6 kWh / 3 h` | `2 kW` |
| `0,3 EUR/kWh * 6 kWh` | `1,80 €` |

International inch/foot/yard/mile and avoirdupois mass factors follow the
[NIST conversion catalog](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8).
Length components can be joined with spaces, `und`, or attached symbols, e.g.
`5ft10inch`; they bind as a whole before arithmetic/conversion. `in` remains
the conversion keyword, so use `inch` or `Zoll` for inches.

Temperatures use affine conversion, including the scale's zero point, following
the [NIST temperature formulas](https://www.nist.gov/pml/owm/si-units-temperature).
Temperatures below absolute zero are rejected. Absolute temperatures can be
converted and compared with `min`/`max`, but cannot be summed, multiplied,
divided or used in percentage questions. They are omitted from automatic totals.
Explicit temperature-difference units are outside this increment.

Data factors distinguish decimal SI prefixes from binary IEC prefixes and use
eight bits per byte, following the [NIST binary-prefix reference](https://physics.nist.gov/cuu/Units/binary.html).
Full unit names such as `Megabyte` and `Mebibyte` are case-insensitive; short
byte/bit symbols are case-sensitive. Parenthesize a rate when dividing a data
amount by it. Data amount, rate and elapsed fixed time can cancel dimensions.

Power uses energy/time dimensions, so multiplying power by a duration yields
energy and dividing energy by power yields duration. Watt-hour factors are
exact (1 Wh = 3,600 J). Monetary prices such as `EUR/kWh` are explicit, offline
rates supplied by the user.

## Calendar dates and clock times

| Input | Meaning/result |
| --- | --- |
| `Heute + 5 Tage` | Five calendar days after today |
| `Heute in 5 Tagen` | Same result, using natural wording |
| `Heute vor 2 Wochen` | Fourteen calendar days before today |
| `in 1 Monat` | One calendar month after today |
| `Übermorgen` / `Vorgestern` | Two calendar days after / before today |
| `Morgen - Gestern` | `2 Tage` |
| `31.01.2026 + 1 Monat` | `28.02.2026` |
| `29.02.2024 + 1 Jahr` | `28.02.2025` |
| `10.10.2026 - 01.10.2026` | `9 Tage` |
| `2026-12-31 + 1 Tag` | `01.01.2027` |
| `09:00 + 2 h 30 min` | `11:30` |
| `09:00 nach 2 Stunden und 30 Minuten` | `11:30` |
| `Jetzt vor 5 Stunden` | Current clock time minus five hours |
| `in 30 Minuten` | Current clock time plus thirty minutes |
| `17:30 - 09:00` | `8,5 h` |
| `02:00 - 22:00` | `-20 h` |
| `22:00 bis 02:00` | Forward interval across midnight: `4 h` |
| `von 09:00 bis 17:30 in Minuten` | `510 min` |
| `31.01.2026 in 1 Monat und 3 Tagen` | `03.03.2026` |
| `29.02.2024 in 1 Jahr und 1 Monat` | `29.03.2025` |
| `von 01.10.2026 bis 10.10.2026 inklusive` | `10 Tage` |
| `Tage bis 31.12.2026` | Calendar days from today to the date |
| `Tage seit 01.01.2026` | Calendar days from the date to today |
| `Tage zwischen 01.10.2026 und 10.10.2026` | `9 Tage` |
| `Minuten bis 17:00` | Minutes from now to the next matching clock time |
| `Minuten seit 09:00` | Minutes since the last matching clock time |
| `Wochentag von 29.03.2026` | `Sonntag` |
| `KW am 01.01.2021` | ISO week `53` |
| `TageImMonat(01.02.2024)` | `29 Tage` |
| `TageImQuartal(01.01.2024)` | `91 Tage` |

`in`, `nach` and `vor` accept an explicit date or clock on the left and a
duration on the right. The date/time requirement prevents a scalar such as
`5 in 2 Tagen` from being silently treated as a date. The duration can be a
variable, a stable row reference or a numeric form field followed by its unit.
Inflected forms such as `Tagen`, `Monaten` and `Jahren` work too. Parentheses
allow expressions such as `Heute in (2 + 3) Tagen`. Natural shifts have the same
precedence as addition/subtraction; `Jetzt vor 5 h + 30 min` adds thirty minutes
after subtracting five hours. Parenthesize the combined duration to subtract
both, or use `Jetzt vor 5 h und 30 min`.

Without an explicit origin, `in …` and `vor …` choose today for days, weeks,
months and years, or now for hours, minutes and seconds. This choice follows the
duration's unit, not its magnitude: `in 24 Stunden` returns a clock time, while
`in 1 Tag` returns a calendar date. Implicit origins use the built-in today/now
even if variables named `heute` or `jetzt` exist. Explicit uses of those names
still respect local definitions. `in cm` after a quantity remains an ordinary
unit conversion; `in 5 Tagen` after a date is a temporal shift.

`von … bis …` works with two dates or two clocks, including variables, relative
values and parenthesized expressions. Its result can be converted to a fixed
duration unit, e.g. `von Gestern bis Morgen in Stunden`. This is a bounded text
grammar; ordinary prose is not interpreted as unrestricted natural language.

Dates accept `TT.MM.JJJJ` (single-digit day/month also work) or ISO `JJJJ-MM-TT`.
Years 1–9999 are validated, including Gregorian leap years. Integer calendar
offsets are bounded; month/year shifts clamp to the final valid day of the target
month. They are not converted to an assumed 30-day month or 365-day year.
Date arithmetic uses calendar days, so daylight-saving changes never turn a
one-day date difference into 23 or 25 hours. A date has no time-of-day; fixed
durations applied to dates must represent whole days.

### Calendar queries and combined periods

`Wochentag von datum`, `Wochentag datum` and `weekday(datum)` return a weekday
name. `Kalenderwoche von datum`, `KW am datum` and `weeknum(datum)` return the
ISO week number: weeks start on Monday and week 1 contains January 4. The week
number can therefore belong to the neighboring ISO week-year at a year boundary.
`TageImMonat(datum)` / `daysinmonth(datum)` and `TageImQuartal(datum)` /
`daysinquarter(datum)` count calendar days in the containing month or quarter.
These functions accept no argument to use today; bare query names such as `KW`
also use today. Weekday names follow the sheet number locale (German or English).

`Tage bis datum` and `Tage seit datum` use today. Other fixed-duration target
units work too. Date intervals are signed calendar-day differences, including
across DST. With a clock argument, the origin is now and the interval goes forward
to the next, or back to the last, matching time; identical times return zero.
`Tage zwischen a und b` is an explicit interval. `daysbetween(a; b)` is an
alternative for two dates.

Append `inklusive` directly after a date interval to count both endpoints, or use
`inclusivedays(a; b)`. A single-day inclusive interval is one day; reverse
intervals retain a negative sign. Clock intervals cannot use `inklusive`.

Combined durations retain months and fixed seconds separately. For
`Heute in 1 Jahr und 2 Monaten und 3 Tagen`, years/months are accumulated and
applied once, with month-end clamping, then the whole-day part is applied.
The order in which duration components were written does not alter this rule.
Separate shifts such as `date + 1 Jahr + 1 Monat` still apply each shift in turn.
A mixed period can be stored in a variable, copied, referenced or multiplied/
divided by a scalar. It cannot be converted to an assumed number of days or
applied to a clock. A date offset still requires whole months and whole days.

`Heute`, `Morgen`, `Gestern`, `Jetzt` also accept `today`, `tomorrow`, `yesterday`,
`now`; German `Übermorgen` and `Vorgestern` extend the relative date aliases.
They and implicit-origin phrases use the timezone already stored in the sheet. `Jetzt` has minute
precision; relative values refresh at minute boundaries and when the browser
regains focus, without changing or saving the sheet. Each evaluation captures
one time context so definitions and their dependents cannot disagree at midnight.
Invalid timezones return an explicit hint instead of silently falling back.

Clock times accept `HH:MM` or `HH:MM:SS` (00:00 through 23:59:59). Offsets use
whole seconds and wrap at midnight. Subtraction is signed; `bis` means the forward
interval to the next matching clock time, returning zero for identical times.
These are wall-clock planning values, without a date, DST elapsed-time or city
timezone conversion. Labels remain possible, e.g. `Ende: 09:00 + 2 h`.

Dates, clock times, weekday names and mixed calendar periods are not additive
totals. Automatic, subtotal and total rows omit them; fixed durations and
compatible ordinary quantities still participate.
Explicit `sum(date; date)` is rejected. See [workdays and working time](workdays.md)
for Monday–Friday planning and configurable hours per day. Regional holidays and
other advanced inventory categories remain outside this increment.
