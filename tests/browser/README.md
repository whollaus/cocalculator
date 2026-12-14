# Browser tests

The browser suite uses Playwright Chromium and a dedicated Nextcloud 35 instance. From the app directory, install Chromium with `npx playwright install chromium`. Configure the two test accounts as described in the [integration test guide](../integration/README.md), then set the following paths for the checks you run.

| Setting | Purpose |
| --- | --- |
| `COCALC_TEST_LOG` | Readable Nextcloud JSON log. The runner checks entries appended during the test. |
| `COCALC_REPORT_DIR` | Optional destination for JSON reports and screenshots from the runner. |
| `COCALC_SCREENSHOTS` | Optional destination for screenshots from the standalone chart checks. Defaults to the system temporary directory. |
| `COCALC_GRID_TOOLS` | For layout checks, the directory containing the grid measurement module `grid-probe.mjs` and its validator `check-layout.py`. |
| `COCALC_TEST_CATALOG` | Optional path to the installed German translation catalog for bilingual checks. Defaults to the catalog in the checkout. |

Run `npm run test:e2e -- lifecycle` for sheet creation, editing and reopening. Run `npm run test:e2e` for the full suite. Live checks create sample sheets. The standalone chart, table and tracker helpers in this directory can also be called with a Playwright page displaying the corresponding fixture.
