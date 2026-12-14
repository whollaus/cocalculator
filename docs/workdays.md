# Workdays and working time

Workdays run from Monday to Friday. Regional public holidays are counted as ordinary weekdays.

| Input | Result |
| --- | --- |
| `02.10.2026 + 1 Arbeitstag` | `05.10.2026` |
| `Heute in 5 Arbeitstagen` | Date five workdays after today |
| `Heute vor 5 Arbeitstagen` | Date five workdays before today |
| `Arbeitstage zwischen 01.10.2026 und 10.10.2026` | `6 Arbeitstage` |
| `Arbeitstage von 01.10.2026 bis 10.10.2026 inklusive` | `7 Arbeitstage` |
| `Arbeitstage bis 31.12.2026` | Workdays from today to the date |
| `Arbeitstage seit 01.10.2026` | Workdays from the date to today |
| `Arbeitstage in 3 Wochen` | `15 Arbeitstage` |
| `Arbeitsstunden in 3 Wochen` | `120 h` |
| `workdays(02.10.2026; 05.10.2026)` | `1 Arbeitstage` |
| `inclusiveworkdays(02.10.2026; 05.10.2026)` | `2 Arbeitstage` |
| `workhours(01.10.2026; 10.10.2026; 7,5 h)` | `45 h` |
| `workhours(5 Arbeitstage; 7,5 h)` | `37,5 h` |
| `workdays(15 h; 7,5 h)` | `2 Arbeitstage` |
| `500 EUR/Arbeitstag * 5 Arbeitstage` | `2.500,00 €` |

## Interval and offset rules

Ordinary workday intervals exclude the start date and include the end date, like
the existing calendar-day difference. Reverse intervals negate the forward count.
`inklusive` or `inclusiveworkdays(a; b)` counts both endpoints when they are
weekdays. A same-date ordinary interval is zero; a same-date inclusive interval
is one on weekdays and zero on weekends.

`von a bis b in Arbeitstage` and `von a bis b in Arbeitsstunden` work too.
Add `inklusive` before `in` to count both endpoints. Time-only arguments are
rejected: workdays require civil dates.

Offsets do not count the origin. From a weekend, a positive offset first reaches
Monday and a negative offset first reaches Friday. Zero retains the date.
Offsets must be whole workdays and are bounded to 120,000; resulting dates must
remain in years 1–9999. Full weeks are handled arithmetically, with at most six
remaining weekdays to inspect, rather than iterating over the entire range.

Implicit origins use today in the sheet timezone. Relative values refresh through
the existing minute/focus mechanism without rewriting or saving source. Working
time remains independent of DST elapsed-clock hours.

## Hours per day

Working hours default to eight hours per workday. An explicit function parameter
sets the day length: `workhours(start; end; 7,5 h)` or
`workhours(count Arbeitstage; 7,5 h)`. `workdays(duration; 7,5 h)` converts a fixed
duration to a possibly fractional workday count. Plain `7,5` also means hours;
an explicit fixed duration such as `450 min` works too. Values must be greater
than zero and at most 24 hours.

The parameter lives in the calculation source. Shared sheets therefore use the
same explicit day length regardless of personal preferences. `Arbeitstage` has a
distinct dimension; it is never silently converted to a 24-hour calendar day.
Use `workhours(1 Arbeitstag)` instead of `1 Arbeitstag in h`. A normal `Tag`
remains exactly 24 fixed hours.
