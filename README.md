# CoCalculator

**English** · [Deutsch](docs/readme.de.md)

**A notepad that does the math.** CoCalculator brings formulas, tables, charts and notes together on one sheet in Nextcloud 35. Save a calculation as a template with input fields so you can reuse it or share a working calculator with your team.

In the website estimate below, you set the hourly rate once. Change it and you’ll see the new cost of design, development and testing. The deposit and final payment update too. A note alongside the figures tells the client that the price includes two rounds of revisions.

![A project estimate with an editable hourly rate, a cost breakdown and a launch checklist](screenshots/estimate.jpg)

[Travel budget with charts](screenshots/charts.jpg) · [Sheet overview](screenshots/sheets.jpg) · [Mobile view](screenshots/mobile.jpg)

## What you can do with a sheet

- **Calculate and reuse values.** Give an hourly rate or budget a name and use it in later formulas. Work with percentages, convert units and currencies, or count the workdays between two dates.
- **Organize your working notes.** Divide a sheet into areas, use headings and a table of contents to move between topics, and attach a note to a figure that needs explaining.
- **Build tables and charts.** List expenses in a table and total each column. Use a chart to compare the totals or show how much each category contributes.
- **Track time and progress.** Start a timer, count completed tasks, or record quantities in a tracker. Use those values in calculations or show progress toward a target.
- **Reuse a calculation as a form.** Save a block of formulas as a personal template with labeled input fields. Insert it into another sheet and enter new figures.

The [full feature list](FEATURES.md) includes worked examples and details for each sheet element.

## Try a sheet

To explore a working estimate, go to **Settings → Example sheets → Add example sheets** and open **02 Example – Project Estimate & Form**. Change the hours and watch the cost breakdown update.

To start from scratch, enter these three lines on a new sheet to price a four-hour job.

```text
hoursWorked = 4
hourlyRate = 60 EUR
hoursWorked * hourlyRate
```

The last line gives **240 EUR**. Change `hoursWorked` to `5` and the estimate becomes **300 EUR**. Add a note on the next line to explain what the hours cover. Type `/` on an empty line to see what else you can insert.

## Saving and sharing

CoCalculator creates a `.cocalc` file when a new sheet first has content. The default folder is `CoCalculator` in your Nextcloud Files. You can choose a different folder in Settings. Open a sheet from either app and use the Files sharing sidebar to grant someone read or edit access.

The file stores the formulas you typed, so another person can see how you reached a result. Autosave checks the file revision before writing. If two people change the same row, the editor offers recovery options, including keeping a separate copy. For a sheet that also needs a password, see the [encryption guide](docs/encryption.md).

## Installation

CoCalculator 1.0 requires Nextcloud 35 and PHP 8.3 or later as supported by your server. To install from a built archive, extract `cocalculator.tar.gz` into a writable apps directory configured in Nextcloud, typically `custom_apps/`. The resulting directory should contain `cocalculator/appinfo/info.xml`. From the Nextcloud installation directory, run the following command as the web server user:

```sh
php occ app:enable cocalculator
```

To build from source, place the checkout in the apps directory under the name `cocalculator`. With Node.js 24, npm and PHP available, run the following in the checkout, then enable the app as above:

```sh
npm ci
npm test
npm run build
```

## Documentation

- [Tables and trackers](docs/tables-and-trackers.md) explains when a cell contains text, a number or a formula.
- The [English–German glossary](docs/GLOSSARY.md) explains the interface terms and what happens to formulas when you switch languages.
- See the [changelog](CHANGELOG.md) for release notes and the [security policy](SECURITY.md) for private reporting.

CoCalculator is licensed under the [GNU Affero General Public License, version 3 or later](LICENSE).
