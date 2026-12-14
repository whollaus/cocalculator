<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Controller;

use OCA\CoCalculator\Service\FavoriteService;
use OCA\CoCalculator\Service\SheetAppearanceService;
use OCA\CoCalculator\Service\SheetSearchQuery;
use OCA\CoCalculator\Service\StorageFolderService;
use OCA\CoCalculator\Service\TagService;
use OCP\IL10N;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http;
use OCP\Constants;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\Files\StorageNotAvailableException;
use OCP\IRequest;
use OCP\IUserSession;
use OCP\Share\IManager as ShareManager;
use Psr\Log\LoggerInterface;

class SheetController extends Controller {
	private const MAX_SHEETS = 500;

	public function __construct(
		string $appName,
		IRequest $request,
		private IRootFolder $rootFolder,
		private IUserSession $userSession,
		private FavoriteService $favorites,
		private SheetAppearanceService $sheetAppearance,
		private TagService $tagService,
		private LoggerInterface $logger,
		private StorageFolderService $storageFolder,
		private IL10N $l10n,
		private ?ShareManager $shareManager = null,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	public function index(string $fileIds = '', string $query = '', string $cursor = '', int $limit = self::MAX_SHEETS): DataResponse {
		$user = $this->userSession->getUser();
		$userId = $user?->getUID();
		if ($user === null || $userId === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}

		// Bounded background hydration. Resolve every ID through the current user's
		// Files view again; a cached list never grants access after revocation.
		if ($fileIds !== '') {
			$ids = explode(',', $fileIds);
			if (count($ids) > 16 || array_filter($ids, static fn ($id) => preg_match('/^[1-9]\d{0,19}$/', $id) !== 1)) {
				return new DataResponse(['error' => $this->l10n->t('Invalid file ids')], Http::STATUS_BAD_REQUEST);
			}
			$sheets = [];
			foreach (array_unique($ids) as $id) {
				$response = $this->show($id);
				if ($response->getStatus() === 200) $sheets[] = $response->getData();
			}
			return new DataResponse(['sheets' => $sheets, 'truncated' => false]);
		}

		$query = trim($query);
		if ($limit < 1 || $limit > self::MAX_SHEETS || mb_strlen($query) > 1024
			|| ($cursor !== '' && !preg_match('/^([0-9]{1,12}):([0-9]{1,10})$/D', $cursor, $parts))) {
			return new DataResponse(['error' => $this->l10n->t('Invalid list parameters')], Http::STATUS_BAD_REQUEST);
		}
		$until = $cursor === '' ? null : (int)$parts[1];
		$offset = $cursor === '' ? 0 : (int)$parts[2];

		try {
			$sheets = [];
			$sheetFiles = [];
			$userFolder = $this->rootFolder->getUserFolder($userId);
			$rootRelative = $this->storageFolder->forUser($userId);
			$appRoot = $this->storageFolder->resolveRoot($userFolder, $rootRelative, false);
			if ($appRoot === null) {
				return new DataResponse(['sheets' => [], 'favoriteFileIds' => [], 'truncated' => false]);
			}
			$prefix = '/' . $userId . '/files/' . $rootRelative;
			// Anchor the next page by modification time. The offset only counts
			// ties at that second, ordered by file ID by SheetSearchQuery.
			$nodes = $appRoot->search(new SheetSearchQuery($user, $limit + 1, $query, $until, $offset));
			$page = array_slice($nodes, 0, $limit);
			foreach ($page as $node) {
				if ($node instanceof File && $this->isSheet($node) && $node->isReadable() && $this->isInStorageFolder($node, $prefix)) {
					$sheet = $this->metadata($node, $userId, false);
					if ($query !== '' && mb_stripos($sheet['path'], $query) === false) continue;
					$sheets[$sheet['fileId']] = $sheet;
					$sheetFiles[(string)$node->getId()] = $node;
				}
			}
			$favoriteIds = $this->favorites->listFavoriteIds($userId);
			$favoriteOrder = array_flip($favoriteIds);
			$favoritesComplete = $query === '' && $cursor === '';
			// Old favorited sheets must survive the recent-file search limit.
			if ($favoritesComplete && count($nodes) > $limit) {
				$checkedFavorites = 0;
				foreach ($favoriteIds as $id) {
					if (isset($sheetFiles[$id])) {
						continue;
					}
					if ($checkedFavorites >= self::MAX_SHEETS) {
						$favoritesComplete = false;
						break;
					}
					$checkedFavorites++;
					foreach ($userFolder->getById((int)$id) as $node) {
						if ($node instanceof File && $this->isSheet($node) && $node->isReadable() && $this->isInStorageFolder($node, $prefix)) {
							$sheets[$id] = $this->metadata($node, $userId, false);
							$sheetFiles[$id] = $node;
							break;
						}
					}
				}
			}
			usort($sheets, static function (array $left, array $right) use ($favoriteOrder): int {
				$leftRank = $favoriteOrder[$left['fileId']] ?? null;
				$rightRank = $favoriteOrder[$right['fileId']] ?? null;
				if ($leftRank !== null && $rightRank !== null) return $leftRank <=> $rightRank;
				if ($leftRank !== null) return -1;
				if ($rightRank !== null) return 1;
				return $right['mtime'] <=> $left['mtime'];
			});
			$nextIndex = count($page);
			if (count($sheets) > $limit) {
				// Favorites sort first. The first omitted row can still be a favorite.
				if (isset($favoriteOrder[$sheets[$limit]['fileId']])) {
					$favoritesComplete = false;
				}
				$sheets = array_slice($sheets, 0, $limit);
				// Extra favorites can displace recent rows on the first page.
				$selected = array_flip(array_column($sheets, 'fileId'));
				foreach ($page as $i => $node) {
					if (isset($sheetFiles[$node->getId()]) && !isset($selected[$node->getId()])) {
						$nextIndex = $i;
						break;
					}
				}
			}
			$nextCursor = null;
			if (isset($nodes[$nextIndex])) {
				$time = $nodes[$nextIndex]->getMTime();
				$ties = $time === $until ? $offset : 0;
				for ($i = $nextIndex - 1; $i >= 0 && $nodes[$i]->getMTime() === $time; $i--) $ties++;
				$nextCursor = $time . ':' . $ties;
			}
			$fileTagsById = $this->tagService->tagsForFiles($user, array_column($sheets, 'fileId'));
			$shared = $this->outgoingShares($sheets, $sheetFiles, $userId);
			foreach ($sheets as &$sheet) {
				$sheet['sharedByMe'] = isset($shared[$sheet['fileId']]);
				$appearance = $this->sheetAppearance->forFile($sheetFiles[$sheet['fileId']], $userId, true);
				$sheet['fileTags'] = $fileTagsById[$sheet['fileId']] ?? [];
				$sheet['appearancePending'] = $appearance === null;
				if ($appearance !== null) $sheet = array_merge($sheet, ['icon' => 'page', 'color' => null, 'encrypted' => false, 'formLocked' => false, 'elements' => [], 'firstAreaNote' => '', 'tags' => []], $appearance);
			}
			unset($sheet);

			$visibleIds = array_flip(array_column($sheets, 'fileId'));
			$favoriteSheetIds = array_values(array_filter($favoriteIds, static fn (string $id): bool => isset($visibleIds[$id])));

			return new DataResponse(['sheets' => $sheets, 'favoriteFileIds' => $favoriteSheetIds, 'favoritesComplete' => $favoritesComplete, 'truncated' => $nextCursor !== null, 'nextCursor' => $nextCursor]);
		} catch (\Throwable $e) {
			$this->logger->error('CoCalculator sheet listing failed', ['app' => 'cocalculator', 'exception' => $e]);
			return new DataResponse(['error' => $this->l10n->t('Calculation sheets could not be listed')], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	#[NoAdminRequired]
	public function show(string $fileId, bool $details = true): DataResponse {
		$userId = $this->userSession->getUser()?->getUID();
		if ($userId === null) {
			return new DataResponse(['error' => $this->l10n->t('Authentication required')], Http::STATUS_UNAUTHORIZED);
		}
		if (preg_match('/^[1-9]\d{0,19}$/', $fileId) !== 1 || filter_var($fileId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) === false) {
			return new DataResponse(['error' => $this->l10n->t('Invalid file id')], Http::STATUS_BAD_REQUEST);
		}

		try {
			foreach ($this->rootFolder->getUserFolder($userId)->getById((int)$fileId) as $node) {
				if ($node instanceof File && $this->isSheet($node) && $node->isReadable()) {
					return new DataResponse($this->metadata($node, $userId, $details));
				}
			}
		} catch (NotFoundException|NotPermittedException) {
			// Use the same response for missing files and revoked access.
		} catch (\Throwable $e) {
			$this->logger->error('CoCalculator sheet lookup failed', ['app' => 'cocalculator', 'fileId' => $fileId, 'exception' => $e]);
			$status = $e instanceof StorageNotAvailableException ? Http::STATUS_SERVICE_UNAVAILABLE : Http::STATUS_INTERNAL_SERVER_ERROR;
			return new DataResponse(['error' => $this->l10n->t('The sheet could not be loaded.')], $status);
		}

		return new DataResponse(['error' => $this->l10n->t('Calculation sheet not found or not readable')], Http::STATUS_NOT_FOUND);
	}

	private function isSheet(File $file): bool {
		return strtolower($file->getExtension()) === 'cocalc';
	}

	private function isInStorageFolder(File $file, string $prefix): bool {
		return str_starts_with($file->getPath(), $prefix . '/');
	}

	private function appearance(File $file, string $userId): array {
		return array_merge(
			['icon' => SheetAppearanceService::DEFAULT_ICON, 'color' => null, 'encrypted' => false, 'formLocked' => false, 'elements' => [], 'firstAreaNote' => '', 'tags' => []],
			$this->sheetAppearance->forFile($file, $userId),
		);
	}

	/** Resolve outgoing shares once per folder, including shared parent folders. */
	private function outgoingShares(array $sheets, array $files, string $userId): array {
		if ($this->shareManager === null) return [];
		$folders = [];
		$shared = [];
		try {
			foreach ($sheets as $sheet) {
				if ($sheet['shared']) continue;
				$id = $sheet['fileId'];
				$path = dirname($files[$id]->getPath());
				$folders[$path] ??= $this->sharesInFolder($files[$id]->getParent(), $userId, $folders);
				if ($folders[$path] === true || !empty($folders[$path][$id])) $shared[$id] = true;
			}
		} catch (\Throwable $e) {
			$this->logger->warning('Could not load outgoing sheet shares', ['app' => 'cocalculator', 'exception' => $e]);
		}
		return $shared;
	}

	private function sharesInFolder(Folder $folder, string $userId, array &$folders): array|true {
		$path = $folder->getPath();
		if (str_starts_with($path, '/' . $userId . '/files/')) {
			$parent = dirname($path);
			$folders[$parent] ??= $this->sharesInFolder($folder->getParent(), $userId, $folders);
			if ($folders[$parent] === true || !empty($folders[$parent][$folder->getId()])) return true;
		}
		return $this->shareManager->getSharesInFolder($userId, $folder, true);
	}

	private function metadata(File $file, string $userId, bool $includeAppearance = true): array {
		$permissions = $file->getPermissions();
		$path = $file->getPath();
		$prefix = '/' . $userId . '/files';
		if (str_starts_with($path, $prefix)) {
			$path = substr($path, strlen($prefix));
		}
		$title = preg_replace('/\.cocalc$/i', '', $file->getName()) ?: 'Neues Blatt';

		$metadata = [
			'fileId' => (string)$file->getId(),
			'path' => $path === '' ? '/' . $file->getName() : $path,
			'name' => $file->getName(),
			'title' => $title,
			'etag' => trim($file->getEtag(), '"'),
			'mtime' => $file->getMTime(),
			'size' => $file->getSize(),
			'owner' => $file->getOwner()?->getUID() ?? '',
			'shared' => ($file->getOwner()?->getUID() ?? $userId) !== $userId,
			'writable' => ($permissions & Constants::PERMISSION_UPDATE) !== 0,
			'deletable' => ($permissions & Constants::PERMISSION_DELETE) !== 0,
			'movable' => $file->getInternalPath() !== '' && $file->isUpdateable() && $file->isDeletable(),
			'storageKey' => hash('sha256', $file->getStorage()->getId()),
			'shareable' => ($permissions & Constants::PERMISSION_SHARE) !== 0,
		];
		// Revision/permission checks never need to open the document body. Omit
		// appearance fields entirely so partial responses cannot reset the UI.
		if (!$includeAppearance) {
			return $metadata;
		}
		$extra = $this->appearance($file, $userId);
		$user = $this->userSession->getUser();
		$extra['fileTags'] = $user !== null
			? ($this->tagService->tagsForFiles($user, [(string)$file->getId()])[(string)$file->getId()] ?? [])
			: [];
		return array_merge($metadata, $extra);
	}
}
