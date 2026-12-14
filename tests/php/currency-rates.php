<?php
declare(strict_types=1);

namespace OCP { interface IAppConfig {} }
namespace OCP\Http\Client { interface IClientService {} }
namespace OCP\Lock { interface ILockingProvider { public const LOCK_EXCLUSIVE = 2; } }
namespace {
	require dirname(__DIR__, 2) . '/lib/Service/CurrencyRateService.php';
	function check(bool $condition, string $message): void { if (!$condition) throw new \RuntimeException($message); }
	class RateConfig implements \OCP\IAppConfig {
		public array $values = [];
		public function getValueString($app, $key, $default = '', $lazy = false): string { return $this->values[$key] ?? $default; }
		public function setValueString($app, $key, $value, $lazy = false): bool { check($app === 'cocalculator' && $lazy, 'Use app-owned lazy config'); $this->values[$key] = $value; return true; }
	}
	class RateClient implements \OCP\Http\Client\IClientService {
		public int $calls = 0; public bool $fail = false;
		public bool $asStream = false;
		/** @var resource|null */
		public $lastStream = null;
		public string $body = '[{"base":"EUR","quote":"USD","rate":1.23456789123456789,"date":"2026-10-02","providers":[{"key":"ECB"},{"key":"BAD","excluded":true}]},{"base":"EUR","quote":"CHF","rate":0.94,"date":"2026-10-02"}]';
		public function newClient(): self { return $this; }
		public function get($url, $options): object {
			$this->calls++;
			check($url === 'https://api.frankfurter.dev/v2/rates?base=EUR&expand=providers', 'Only fixed HTTPS endpoint, no sheet/amount data');
			check($options['allow_redirects'] === false && $options['timeout'] === 8 && ($options['stream'] ?? false) === true, 'Bounded streaming HTTPS request without redirects');
			if ($this->fail) throw new \RuntimeException('API offline');
			if ($this->asStream) {
				$stream = fopen('php://memory', 'r+b');
				check(is_resource($stream), 'Memory stream must open');
				fwrite($stream, $this->body);
				rewind($stream);
				$this->lastStream = $stream;
				return new class($stream) {
					public function __construct(private $stream) {}
					public function getStatusCode(): int { return 200; }
					public function getBody() { return $this->stream; }
				};
			}
			$body = $this->body;
			return new class($body) {
				public function __construct(private string $body) {}
				public function getStatusCode(): int { return 200; }
				public function getBody(): string { return $this->body; }
			};
		}
	}
	class RateLock implements \OCP\Lock\ILockingProvider {
		public bool $busy = false; public int $released = 0;
		public function acquireLock($key, $type): void { if ($this->busy) throw new \RuntimeException('locked'); }
		public function releaseLock($key, $type): void { $this->released++; }
	}
	$config = new RateConfig(); $client = new RateClient(); $lock = new RateLock();
	$l10n = require __DIR__ . '/fixtures/l10n.php';
	$service = new \OCA\CoCalculator\Service\CurrencyRateService($config, $client, $lock, $l10n);
	check($service->status()['fetchedAt'] === null && $client->calls === 0, 'Status must not create cache or fetch');
	$first = $service->rates();
	check($first['refreshed'] && !$first['stale'] && $client->calls === 1, 'Cold cache fetches once');
	check($first['rates']['USD']['rate'] === '1.23456789123456789', 'Exact API decimal digits retained');
	check($first['rates']['USD']['providers'] === ['ECB'], 'Excluded sources not attributed');
	check($service->rates()['fetchedAt'] === $first['fetchedAt'] && $client->calls === 1, 'Daily cache is reused');
	check(!$service->rates(true)['stale'] && $client->calls === 1, 'Immediate repeated successful refreshes do not invent outage warnings');
	$config->values['currency_attempt_v1'] = '0'; $client->fail = true;
	$older = json_decode($config->values['currency_daily_v1'], true); $older['fetchedAt'] = '2026-10-01T09:00:00Z';
	$config->values['currency_daily_v1'] = json_encode($older); $original = $config->values['currency_daily_v1'];
	$fallback = $service->rates();
	check($fallback['stale'] && $fallback['fetchedAt'] === $older['fetchedAt'] && $fallback['rates'] === $first['rates'], 'Outage retains and labels last successful rates');
	check($config->values['currency_daily_v1'] === $original, 'Failure never overwrites persistent last cache');
	check($service->rates()['stale'] && $client->calls === 2, 'Failed requests back off');
	$config->values['currency_attempt_v1'] = '0'; $client->fail = false; $client->body = '[{"base":"EUR","quote":"USD","rate":0,"date":"2026-10-02"},{}]';
	check($service->rates(true)['stale'] && $config->values['currency_daily_v1'] === $original, 'Invalid API response retains old table');
	$config->values['currency_attempt_v1'] = '0'; $client->body = '[{"base":"EUR","quote":"1INCH","rate":0.5,"date":"2026-11-21"},{"base":"EUR","quote":"USD","rate":1.15,"date":"2026-11-21"}]';
	check($service->rates(true)['stale'] && $config->values['currency_daily_v1'] === $original, 'Feed with fewer than two valid 3-4-letter currencies retains old table');
	foreach (['', 'BAD QUOTE'] as $badQuote) {
		$config->values['currency_attempt_v1'] = '0';
		$client->body = json_encode([['base' => 'EUR', 'quote' => $badQuote, 'rate' => 1.0, 'date' => '2026-11-21'], ['base' => 'EUR', 'quote' => 'USD', 'rate' => 1.15, 'date' => '2026-11-21'], ['base' => 'EUR', 'quote' => 'CHF', 'rate' => 0.94, 'date' => '2026-11-21']]);
		check($service->rates(true)['stale'] && $config->values['currency_daily_v1'] === $original, 'Malformed quote retains old table');
	}
	$config->values['currency_attempt_v1'] = '0'; $lock->busy = true;
	check($service->rates()['stale'], 'Concurrent refresh returns labelled fallback');
	$empty = new RateConfig(); $offline = new RateClient(); $offline->fail = true; $emptyService = new \OCA\CoCalculator\Service\CurrencyRateService($empty, $offline, new RateLock(), $l10n);
	try { $emptyService->rates(); throw new \LogicException('Missing cache must fail'); }
	catch (\RuntimeException $e) { check(str_contains($e->getMessage(), 'No saved rates'), 'Cold outage has a useful error'); }
	check(!isset($empty->values['currency_daily_v1']), 'Failed cold fetch does not fabricate a cache');
	$cryptoConfig = new RateConfig(); $cryptoClient = new RateClient();
	$cryptoClient->body = '[{"base":"EUR","quote":"AAVE","rate":0.011261,"date":"2026-11-21","providers":[{"key":"CM"}]},{"base":"EUR","quote":"USDC","rate":1.08,"date":"2026-11-21","providers":[{"key":"CM"}]},{"base":"EUR","quote":"USDT","rate":1.08,"date":"2026-11-21","providers":[{"key":"CM"}]},{"base":"EUR","quote":"BTC","rate":0.000017991,"date":"2026-11-21","providers":[{"key":"CM"}]},{"base":"EUR","quote":"XAU","rate":0.00030071,"date":"2026-11-22","providers":[{"key":"ECB"}]},{"base":"EUR","quote":"WBTCX","rate":0.000018,"date":"2026-11-21"},{"base":"EUR","quote":"1INCH","rate":2.5,"date":"2026-11-21"},{"base":"EUR","quote":"USD","rate":1.15,"date":"2026-11-21","providers":[{"key":"ECB"}]},{"base":"EUR","quote":"CHF","rate":0.94,"date":"2026-11-21"}]';
	$cryptoRates = (new \OCA\CoCalculator\Service\CurrencyRateService($cryptoConfig, $cryptoClient, new RateLock(), $l10n))->rates(true);
	check($cryptoRates['refreshed'] && !$cryptoRates['stale'] && array_keys($cryptoRates['rates']) === ['AAVE', 'USDC', 'USDT', 'BTC', 'XAU', 'USD', 'CHF'] && !isset($cryptoRates['rates']['WBTCX'], $cryptoRates['rates']['1INCH']), 'Feed keeps 3- and 4-letter currencies/crypto/metals and skips 5+ letter or alphanumeric tickers');
	$legacyConfig = new RateConfig(); $legacyClient = new RateClient();
	$legacyConfig->values['currency_daily_v1'] = json_encode(['schema' => 1, 'fetchedAt' => gmdate('Y-m-d\TH:i:s\Z'), 'rates' => ['USD' => ['rate' => '1.10', 'date' => gmdate('Y-m-d'), 'providers' => ['ECB']], 'CHF' => ['rate' => '0.94', 'date' => gmdate('Y-m-d'), 'providers' => []]]]);
	$legacyClient->fail = true;
	$legacyService = new \OCA\CoCalculator\Service\CurrencyRateService($legacyConfig, $legacyClient, new RateLock(), $l10n);
	$legacyFallback = $legacyService->rates();
	check($legacyFallback['stale'] && array_keys($legacyFallback['rates']) === ['USD', 'CHF'], 'Legacy same-day cache without format 2 still serves as offline fallback');
	$legacyConfig->values['currency_attempt_v1'] = '0'; $legacyClient->fail = false;
	$legacyClient->body = '[{"base":"EUR","quote":"USDC","rate":1.0989,"date":"2026-11-21"},{"base":"EUR","quote":"BTC","rate":0.000017991,"date":"2026-11-21"},{"base":"EUR","quote":"USD","rate":1.15,"date":"2026-11-21"},{"base":"EUR","quote":"CHF","rate":0.94,"date":"2026-11-21"}]';
	$upgraded = $legacyService->rates();
	$storedUpgraded = json_decode($legacyConfig->values['currency_daily_v1'], true);
	check($upgraded['refreshed'] && !$upgraded['stale'] && ($storedUpgraded['format'] ?? 0) === 2 && isset($upgraded['rates']['USDC'], $upgraded['rates']['BTC']), 'Online request upgrades legacy same-day cache once to format 2');
	$callsBeforeReuse = $legacyClient->calls;
	$reused = $legacyService->rates();
	check(!$reused['refreshed'] && !$reused['stale'] && $legacyClient->calls === $callsBeforeReuse, 'Upgraded format 2 cache is reused on same day without extra fetch');

	// Stream resource body tests (bounded read + guaranteed stream closure).
	$streamConfig = new RateConfig(); $streamClient = new RateClient(); $streamClient->asStream = true;
	$streamService = new \OCA\CoCalculator\Service\CurrencyRateService($streamConfig, $streamClient, new RateLock(), $l10n);
	$streamOk = $streamService->rates(true);
	check($streamOk['refreshed'] && !$streamOk['stale'] && $streamOk['rates']['USD']['rate'] === '1.23456789123456789', 'Stream resource response parses and caches normally');
	check(!is_resource($streamClient->lastStream), 'Currency rate stream resource is closed after reading');
	$savedBeforeOversize = $streamConfig->values['currency_daily_v1'];
	$streamConfig->values['currency_attempt_v1'] = '0';
	$streamClient->body = str_repeat(' ', 1_000_005);
	$streamOversize = $streamService->rates(true);
	check($streamOversize['stale'] && $streamConfig->values['currency_daily_v1'] === $savedBeforeOversize, 'Oversized streaming currency payload is rejected without overwriting cache');
	check(!is_resource($streamClient->lastStream), 'Oversized streaming resource is still closed after bounded read');

	echo "Currency cache service checks passed.\n";
}
