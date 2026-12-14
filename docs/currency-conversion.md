# Currency conversion

Enter `100 EUR in USD` to convert euros to US dollars. You can also use a variable holding an amount, such as `budget in CHF`. The conversion uses a reference rate obtained by your Nextcloud server from Frankfurter. The request contains currency data only. Your amounts and sheet text stay in Nextcloud.

Each conversion saves its rate with the row. Reopening the sheet or editing the amount uses that same rate, so an estimate made yesterday still shows the figures you used yesterday. Click the underlined target currency to inspect the rate and its date. You can fetch a newer rate or enter your own and save the change.

If the service is unavailable, the app can use its last saved rate table and shows a warning. Without a quote for the requested pair, you can enter a manual rate. Refreshing the shared rate table in Settings makes newer quotes available for new conversions.
