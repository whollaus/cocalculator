# Integration tests

Run `npm test` for the unit, PHP and frontend checks. To exercise interrupted HTTP requests, write conflicts and recovery against a temporary loopback server, run `npm run test:integration:faults`.

## Live Nextcloud tests

Use a dedicated Nextcloud 35 test instance. These suites create persistent sample sheets, change sharing permissions and exercise storage quotas. Provide its HTTPS origin in `COCALC_TEST_URL`. Supply the passwords for the dedicated `admin` and `testuser` accounts through `COCALC_ADMIN_PASSWORD` and `COCALC_READER_PASSWORD`.

| Command | Coverage |
| --- | --- |
| `npm run test:integration:local` | Files permissions, conditional writes and two encrypted clients editing the same test sheet |
| `npm run test:integration:large-library` | Pagination and search with 601 generated sheets |
| `python3 tests/integration/fresh-install.py ARCHIVE --source NEXTCLOUD_SOURCE` | Install the archive on a disposable SQLite instance and compare the installed files with the archive |

The encrypted-client test generates a fixture password in memory. To reopen its sample later, supply a dedicated sample password through `COCALC_FIXTURE_PASSWORD`. After the rotation check the password is that value followed by `-neu`.

The fresh-install check requires Python 3.12 or later and PHP 8.3 or later with SQLite support. Supply a clean Nextcloud 35 source distribution with `--source` or `COCALC_NC_SOURCE`. Use `--php` to select the PHP executable.
