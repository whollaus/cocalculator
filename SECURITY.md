# Security policy

Currency exchange requests use a fixed verified HTTPS Frankfurter endpoint through
the Nextcloud HTTP client. Only public currency data is requested; sheet content
and amounts stay local. Refreshes require authentication, CSRF protection and rate
limiting. Validated quotes follow the sheet's normal Files permissions, ETag writes,
recovery isolation and optional client-side encryption. See
[currency conversion](docs/currency-conversion.md).

CoCalculator uses the authenticated user's Nextcloud Files view as its authorization boundary. It does not maintain a separate sharing or content database. Mutating app endpoints keep Nextcloud CSRF protection enabled, and WebDAV writes require the ETag that was loaded by the editor.

Please report security issues privately to the maintainer rather than opening a public issue. Include the affected CoCalculator and Nextcloud versions and concise reproduction steps.
