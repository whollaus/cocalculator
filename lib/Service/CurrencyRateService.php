<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Service;

use OCP\IL10N;
use OCP\IAppConfig;
use OCP\Http\Client\IClientService;
use OCP\Lock\ILockingProvider;

/** Public market data only. The last successful table survives cache outages. */
class CurrencyRateService {
	private const APP = 'cocalculator';
	private const CACHE = 'currency_daily_v1';
	private const ATTEMPT = 'currency_attempt_v1';
	private const URL = 'https://api.frankfurter.dev/v2/rates?base=EUR&expand=providers';
	private const LOCK = 'cocalculator:currency-daily-v1';

	public function __construct(private IAppConfig $config, private IClientService $clients, private ILockingProvider $locks, private IL10N $l10n) {}

	public function status(): array {
		$cache = $this->cached();
		return ['source' => 'Frankfurter', 'fetchedAt' => $cache['fetchedAt'] ?? null];
	}

	public function rates(bool $force = false): array {
		$cache = $this->cached();
		if (!$force && $cache && ($cache['format'] ?? 1) >= 2 && substr($cache['fetchedAt'], 0, 10) === gmdate('Y-m-d')) return $this->response($cache);
		$attempt = (int)$this->config->getValueString(self::APP, self::ATTEMPT, '0', true);
		if (time() - $attempt < ($force ? 5 : 60)) {
			if ($cache && strtotime($cache['fetchedAt']) >= $attempt) return $this->response($cache);
			return $this->fallback($cache, $this->l10n->t('Exchange rates could not be reloaded. Wait a moment and try again.'));
		}
		try { $this->locks->acquireLock(self::LOCK, ILockingProvider::LOCK_EXCLUSIVE); }
		catch (\Throwable $e) { return $this->fallback($cache, $this->l10n->t('Exchange rates are being updated. Wait a moment.')); }
		try {
			$this->config->setValueString(self::APP, self::ATTEMPT, (string)time(), true);
			$response = $this->clients->newClient()->get(self::URL, ['timeout' => 8, 'connect_timeout' => 4, 'allow_redirects' => false, 'stream' => true, 'headers' => ['Accept' => 'application/json']]);
			if ($response->getStatusCode() !== 200) throw new \RuntimeException('Unexpected currency response');
			$raw = $response->getBody();
			if (is_resource($raw)) {
				try {
					$body = stream_get_contents($raw, 1_000_001);
				} finally {
					fclose($raw);
				}
			} else {
				$body = is_string($raw) ? $raw : false;
			}
			if (!is_string($body) || strlen($body) > 1_000_000) throw new \RuntimeException('Invalid currency response');
			// Preserve the API's decimal digits instead of round-tripping through a PHP float.
			$body = preg_replace('/("rate"\s*:\s*)([0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)(?=\s*[,}])/', '$1"$2"', $body);
			$rows = json_decode($body, true, 32, JSON_THROW_ON_ERROR);
			$table = $this->normalise($rows);
			$next = ['schema' => 1, 'format' => 2, 'fetchedAt' => gmdate('Y-m-d\TH:i:s\Z'), 'rates' => $table];
			$this->config->setValueString(self::APP, self::CACHE, json_encode($next, JSON_THROW_ON_ERROR), true);
			return $this->response($next, false, '', true);
		} catch (\Throwable $e) {
			return $this->fallback($cache, $this->l10n->t('Frankfurter is unavailable. Using the last saved exchange rate.'));
		} finally { $this->locks->releaseLock(self::LOCK, ILockingProvider::LOCK_EXCLUSIVE); }
	}

	private function fallback(?array $cache, string $warning): array {
		if (!$cache) throw new \RuntimeException($this->l10n->t('Could not load exchange rates. No saved rates are available yet.'));
		return $this->response($cache, true, $warning);
	}
	private function response(array $cache, bool $stale = false, string $warning = '', bool $refreshed = false): array {
		return ['rates' => $cache['rates'], 'fetchedAt' => $cache['fetchedAt'], 'source' => 'Frankfurter', 'stale' => $stale, 'warning' => $warning, 'refreshed' => $refreshed];
	}
	private function cached(): ?array {
		try {
			$cache = json_decode($this->config->getValueString(self::APP, self::CACHE, '', true), true, 32, JSON_THROW_ON_ERROR);
			if (($cache['schema'] ?? null) !== 1 || !is_string($cache['fetchedAt'] ?? null) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/', $cache['fetchedAt'])) return null;
			$rows = [];
			foreach ($cache['rates'] ?? [] as $quote => $entry) $rows[] = ['base' => 'EUR', 'quote' => $quote, 'rate' => $entry['rate'] ?? null, 'date' => $entry['date'] ?? null, 'providers' => array_map(static fn ($key) => ['key' => $key], $entry['providers'] ?? [])];
			$cache['rates'] = $this->normalise($rows);
			return $cache;
		} catch (\Throwable $e) { return null; }
	}
	private function normalise(mixed $rows): array {
		if (!is_array($rows) || count($rows) < 2 || count($rows) > 2000) throw new \RuntimeException('Invalid rate table');
		$table = [];
		foreach ($rows as $row) {
			$quote = is_array($row) ? ($row['quote'] ?? null) : null;
			if (!is_array($row) || ($row['base'] ?? null) !== 'EUR' || !is_string($quote)) throw new \RuntimeException('Invalid rate');
			if (!preg_match('/^[A-Z]{3,4}$/', $quote)) {
				if (preg_match('/^[A-Z0-9._-]{1,30}$/', $quote)) continue;
				throw new \RuntimeException('Invalid rate');
			}
			$rate = $row['rate'] ?? null; $date = $row['date'] ?? null;
			if (isset($table[$quote]) || !is_string($rate) || strlen($rate) > 100 || !preg_match('/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i', $rate) || !is_finite((float)$rate) || (float)$rate <= 0 || (float)$rate > 1e30 || !is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !checkdate((int)substr($date, 5, 2), (int)substr($date, 8, 2), (int)substr($date, 0, 4))) throw new \RuntimeException('Invalid rate');
			$providers = [];
			foreach ($row['providers'] ?? [] as $provider) {
				if (($provider['excluded'] ?? false) === true) continue;
				$key = $provider['key'] ?? null;
				if (!is_string($key) || !preg_match('/^[A-Z0-9_-]{1,30}$/', $key)) throw new \RuntimeException('Invalid provider');
				$providers[] = $key;
			}
			$providers = array_values(array_unique($providers));
			if (count($providers) > 104) throw new \RuntimeException('Invalid providers');
			$table[$quote] = ['rate' => $rate, 'date' => $date, 'providers' => $providers];
		}
		if (count($table) < 2 || count($table) > 500 || !isset($table['USD'])) throw new \RuntimeException('Incomplete rate table');
		return $table;
	}
}
