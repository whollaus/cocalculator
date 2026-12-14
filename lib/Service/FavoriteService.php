<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Service;

use OCP\Files\File;
use OCP\Files\IRootFolder;
use OCP\IConfig;
use OCP\ITagManager;

/** Read and update Nextcloud's native file favorites for readable calculation sheets. */
class FavoriteService {
	private const APP_ID = 'cocalculator';
	private const MAX_LEGACY_PINS = 500;
	private const MIGRATION_KEY = 'favorites_migrated';
	private const LEGACY_PINS_KEY = 'pinned_file_ids';

	public function __construct(
		private ITagManager $tagManager,
		private IRootFolder $rootFolder,
		private IConfig $config,
	) {
	}

	/** @return string[] */
	public function listFavoriteIds(string $userId): array {
		$this->migrateLegacyPinsIfNeeded($userId);
		return $this->rawFavoriteIds($userId);
	}

	/** @return string[]|null */
	public function setFavorite(string $userId, string $fileId, bool $favorite): ?array {
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1) {
			return null;
		}
		$this->migrateLegacyPinsIfNeeded($userId);
		$file = $this->findReadableSheet($userId, $fileId);
		if ($file === null) {
			return null;
		}
		$tags = $this->tagManager->load('files', [], false, $userId);
		if ($tags === null) {
			throw new \RuntimeException('Favorites storage unavailable');
		}
		$current = $this->rawFavoriteIds($userId);
		$alreadyFavorite = in_array($fileId, $current, true);
		if ($favorite && !$alreadyFavorite) {
			if (!$tags->addToFavorites($file->getId())) {
				throw new \RuntimeException('Failed to add file to favorites');
			}
		} elseif (!$favorite && $alreadyFavorite) {
			if (!$tags->removeFromFavorites($file->getId())) {
				throw new \RuntimeException('Failed to remove file from favorites');
			}
		}
		return $this->rawFavoriteIds($userId);
	}

	/** @return string[] */
	private function rawFavoriteIds(string $userId): array {
		$tags = $this->tagManager->load('files', [], false, $userId);
		if ($tags === null) {
			return [];
		}
		$favorites = $tags->getFavorites();
		if (!is_array($favorites)) {
			return [];
		}
		$ids = [];
		foreach ($favorites as $id) {
			if (!is_int($id) && !is_string($id)) {
				continue;
			}
			$value = (string)$id;
			if (preg_match('/^[1-9]\d{0,19}$/', $value) === 1 && !in_array($value, $ids, true)) {
				$ids[] = $value;
			}
		}
		return $ids;
	}

	private function findReadableSheet(string $userId, string $fileId): ?File {
		$userFolder = $this->rootFolder->getUserFolder($userId);
		foreach ($userFolder->getById((int)$fileId) as $node) {
			if ($node instanceof File && strtolower($node->getExtension()) === 'cocalc' && $node->isReadable()) {
				return $node;
			}
		}
		return null;
	}

	private function migrateLegacyPinsIfNeeded(string $userId): void {
		if ($this->config->getUserValue($userId, self::APP_ID, self::MIGRATION_KEY, 'no') === 'yes') {
			return;
		}
		$rawLegacy = $this->config->getUserValue($userId, self::APP_ID, self::LEGACY_PINS_KEY, '');
		$legacy = json_decode($rawLegacy !== '' ? $rawLegacy : '[]', true);
		if (is_array($legacy) && $legacy !== []) {
			$tags = $this->tagManager->load('files', [], false, $userId);
			if ($tags === null) {
				return;
			}
			$existing = $this->rawFavoriteIds($userId);
			$seen = [];
			foreach ($legacy as $entry) {
				if (!is_int($entry) && !is_string($entry)) {
					continue;
				}
				$id = (string)$entry;
				if (preg_match('/^[1-9]\d{0,19}$/', $id) !== 1 || isset($seen[$id])) {
					continue;
				}
				$seen[$id] = true;
				if (count($seen) > self::MAX_LEGACY_PINS) {
					break;
				}
				if (in_array($id, $existing, true)) {
					continue;
				}
				$file = $this->findReadableSheet($userId, $id);
				if ($file === null) {
					continue;
				}
				try {
					if ($tags->addToFavorites($file->getId())) {
						$existing[] = $id;
					}
				} catch (\Throwable) {
				}
			}
		}
		$this->config->setUserValue($userId, self::APP_ID, self::MIGRATION_KEY, 'yes');
		if ($rawLegacy !== '') {
			$this->config->deleteUserValue($userId, self::APP_ID, self::LEGACY_PINS_KEY);
		}
	}
}
