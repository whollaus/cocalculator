<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Service;

use OCP\IL10N;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IConfig;

/** Resolve, validate, and store the user's configured Nextcloud root folder for sheets and templates. */
class StorageFolderService {
	public const APP_ID = 'cocalculator';
	public const CONFIG_KEY = 'storage_folder';
	public const DEFAULT_FOLDER = 'CoCalculator';
	private const MAX_LENGTH = 180;

	public function __construct(
		private IConfig $config,
		private IRootFolder $rootFolder,
		private IL10N $l10n,
	) {
	}

	public function normalize(string $folder): string {
		$trimmed = trim(trim($folder), '/');
		if ($trimmed === '' || str_contains($trimmed, '\\') || preg_match('/[\x00-\x1F\x7F]/', $trimmed) === 1) {
			throw new \InvalidArgumentException($this->l10n->t('Select a valid folder path.'));
		}
		if (mb_strlen($trimmed, 'UTF-8') > self::MAX_LENGTH) {
			throw new \InvalidArgumentException($this->l10n->t('The folder path is too long.'));
		}
		$segments = explode('/', $trimmed);
		foreach ($segments as $segment) {
			$clean = trim($segment);
			if ($clean === '' || $clean === '.' || $clean === '..') {
				throw new \InvalidArgumentException($this->l10n->t('Select a valid folder path.'));
			}
		}
		return implode('/', $segments);
	}

	public function forUser(string $userId): string {
		$raw = (string)$this->config->getUserValue($userId, self::APP_ID, self::CONFIG_KEY, self::DEFAULT_FOLDER);
		try {
			return $this->normalize($raw);
		} catch (\InvalidArgumentException) {
			return self::DEFAULT_FOLDER;
		}
	}

	public function pathForUser(string $userId): string {
		return '/' . $this->forUser($userId);
	}

	public function resolveRoot(Folder $userFolder, string $relativePath, bool $create = false): ?Folder {
		$normalized = $this->normalize($relativePath);
		$current = $userFolder;
		foreach (explode('/', $normalized) as $segment) {
			try {
				$next = $current->get($segment);
			} catch (NotFoundException) {
				if (!$create) {
					return null;
				}
				if (!$current->isCreatable()) {
					throw new NotPermittedException();
				}
				$next = $current->newFolder($segment);
			}
			if (!$next instanceof Folder || !$next->isReadable()) {
				throw new NotPermittedException();
			}
			$current = $next;
		}
		return $current;
	}

	public function assertSelectable(string $userId, string $relativePath): void {
		$normalized = $this->normalize($relativePath);
		$current = $this->rootFolder->getUserFolder($userId);
		$segments = explode('/', $normalized);
		$lastIndex = count($segments) - 1;
		foreach ($segments as $index => $segment) {
			try {
				$next = $current->get($segment);
			} catch (NotFoundException $e) {
				if ($normalized === self::DEFAULT_FOLDER) {
					return;
				}
				throw $e;
			}
			if (!$next instanceof Folder) {
				throw new \InvalidArgumentException($this->l10n->t('The selected path is not a folder.'));
			}
			if (!$next->isReadable() || ($index === $lastIndex && !$next->isCreatable())) {
				throw new NotPermittedException();
			}
			$current = $next;
		}
	}
}
