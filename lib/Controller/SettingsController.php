<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Controller;

use OCA\CoCalculator\Service\FavoriteService;
use OCA\CoCalculator\Service\StorageFolderService;
use OCP\IL10N;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IConfig;
use OCP\IRequest;
use OCP\IUserSession;

class SettingsController extends Controller {
	private const APP_ID = 'cocalculator';

	public function __construct(
		string $appName,
		IRequest $request,
		private IConfig $config,
		private IUserSession $userSession,
		private FavoriteService $favorites,
		private StorageFolderService $storageFolder,
		private IL10N $l10n,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	public function get(): DataResponse {
		$userId = $this->userId();
		if ($userId === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}

		return new DataResponse($this->read($userId));
	}

	#[NoAdminRequired]
	public function setPin(string $fileId, bool $pinned): DataResponse {
		$userId = $this->userId();
		if ($userId === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1) {
			return new DataResponse(['error' => $this->l10n->t('Invalid file id')], Http::STATUS_BAD_REQUEST);
		}

		try {
			$ids = $this->favorites->setFavorite($userId, $fileId, $pinned);
		} catch (\Throwable) {
			return new DataResponse(['error' => $this->l10n->t('Favorites could not be updated')], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
		if ($ids === null) {
			return new DataResponse(['error' => $this->l10n->t('Calculation sheet not found or not readable')], Http::STATUS_NOT_FOUND);
		}
		return new DataResponse(['pinned_file_ids' => $ids]);
	}

	#[NoAdminRequired]
	public function save(
		string $start = 'last',
		string $fixedFileId = '',
		string $lastFileId = '',
		string $themeMode = 'auto',
		bool $showNextcloudHeaderDesktop = true,
		bool $showNextcloudHeaderMobile = false,
		?bool $showLineNumbers = null,
		?string $folderView = null,
		?string $sheetSort = null,
		?string $storageFolder = null,
		?bool $examplesInitialized = null,
	): DataResponse {
		$userId = $this->userId();
		if ($userId === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}
		if (!in_array($start, ['last', 'overview', 'new', 'fixed'], true)) {
			return new DataResponse(['error' => $this->l10n->t('Invalid start preference')], Http::STATUS_BAD_REQUEST);
		}
		if (!in_array($themeMode, ['auto', 'light', 'dark'], true)) {
			return new DataResponse(['error' => $this->l10n->t('Invalid theme mode')], Http::STATUS_BAD_REQUEST);
		}
		if (!$this->validFileId($fixedFileId) || !$this->validFileId($lastFileId)) {
			return new DataResponse(['error' => $this->l10n->t('Invalid file id')], Http::STATUS_BAD_REQUEST);
		}

		$values = [
			'start' => $start,
			'fixed_file_id' => $fixedFileId,
			'last_file_id' => $lastFileId,
			'theme_mode' => $themeMode,
			'show_nextcloud_header_desktop' => $showNextcloudHeaderDesktop ? 'yes' : 'no',
			'show_nextcloud_header_mobile' => $showNextcloudHeaderMobile ? 'yes' : 'no',
		];
		if ($folderView !== null) {
			if (!in_array($folderView, ['auto', 'list', 'folders'], true)) return new DataResponse(['error' => $this->l10n->t('Invalid folder view')], Http::STATUS_BAD_REQUEST);
			$values['folder_view'] = $folderView;
		}
		if ($sheetSort !== null) {
			if (!in_array($sheetSort, ['date', 'name'], true)) return new DataResponse(['error' => $this->l10n->t('Invalid sheet sort')], Http::STATUS_BAD_REQUEST);
			$values['sheet_sort'] = $sheetSort;
		}
		if ($storageFolder !== null) {
			try {
				$normalizedFolder = $this->storageFolder->normalize($storageFolder);
			} catch (\InvalidArgumentException $e) {
				return new DataResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
			}
			if ($normalizedFolder !== $this->storageFolder->forUser($userId)) {
				try {
					$this->storageFolder->assertSelectable($userId, $normalizedFolder);
				} catch (\InvalidArgumentException $e) {
					return new DataResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
				} catch (NotFoundException) {
					return new DataResponse(['error' => $this->l10n->t('The selected folder is unavailable.')], Http::STATUS_NOT_FOUND);
				} catch (NotPermittedException) {
					return new DataResponse(['error' => $this->l10n->t('You do not have write access to the selected folder.')], Http::STATUS_FORBIDDEN);
				}
				$values[StorageFolderService::CONFIG_KEY] = $normalizedFolder;
			}
		}
		// Cached clients may omit this newer preference when saving other settings.
		if ($showLineNumbers !== null) {
			$values['show_line_numbers'] = $showLineNumbers ? 'yes' : 'no';
		}
		if ($examplesInitialized !== null) {
			$values['examples_initialized'] = $examplesInitialized ? 'yes' : 'no';
		}
		foreach ($values as $key => $value) {
			$this->config->setUserValue($userId, self::APP_ID, $key, $value);
		}

		return new DataResponse($this->read($userId));
	}

	private function userId(): ?string {
		return $this->userSession->getUser()?->getUID();
	}

	private function validFileId(string $value): bool {
		return $value === ''
			|| (preg_match('/^[1-9]\d{0,19}$/', $value) === 1
				&& filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) !== false);
	}

	private function read(string $userId): array {
		$storedSort = $this->config->getUserValue($userId, self::APP_ID, 'sheet_sort', 'date');
		$sheetSort = in_array($storedSort, ['date', 'name'], true) ? $storedSort : 'date';
		return [
			'user_id' => $userId,
			'start' => $this->config->getUserValue($userId, self::APP_ID, 'start', 'last'),
			'fixed_file_id' => $this->config->getUserValue($userId, self::APP_ID, 'fixed_file_id', ''),
			'last_file_id' => $this->config->getUserValue($userId, self::APP_ID, 'last_file_id', ''),
			'theme_mode' => $this->config->getUserValue($userId, self::APP_ID, 'theme_mode', 'auto'),
			'show_nextcloud_header_desktop' => $this->config->getUserValue($userId, self::APP_ID, 'show_nextcloud_header_desktop', 'yes') === 'yes',
			'show_nextcloud_header_mobile' => $this->config->getUserValue($userId, self::APP_ID, 'show_nextcloud_header_mobile', 'no') === 'yes',
			'show_line_numbers' => $this->config->getUserValue($userId, self::APP_ID, 'show_line_numbers', 'yes') === 'yes',
			'folder_view' => $this->config->getUserValue($userId, self::APP_ID, 'folder_view', 'auto'),
			'sheet_sort' => $sheetSort,
			'storage_folder' => $this->storageFolder->pathForUser($userId),
			'examples_initialized' => $this->config->getUserValue($userId, self::APP_ID, 'examples_initialized', '') === 'yes',
			'pinned_file_ids' => $this->favorites->listFavoriteIds($userId),
		];
	}
}
