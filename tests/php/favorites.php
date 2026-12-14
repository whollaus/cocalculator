<?php

declare(strict_types=1);

namespace Psr\Log {
	interface LoggerInterface {
		public function error($message, $context = []);
	}
}

namespace OCP {
	interface IUser {
		public function getUID();
	}
	interface IRequest {}
	interface IUserSession {
		public function getUser();
	}
	interface IConfig {
		public function getUserValue($userId, $appName, $key, $default = '');
		public function setUserValue($userId, $appName, $key, $value);
		public function deleteUserValue($userId, $appName, $key);
	}
	interface ITags {
		public const string TAG_FAVORITE = '_$!<Favorite>!$_';
		public function getFavorites();
		public function addToFavorites($objid);
		public function removeFromFavorites($objid);
	}
	interface ITagManager {
		public function load($type, $defaultTags = [], $includeShared = false, $userId = null);
	}
	class Constants {
		public const PERMISSION_UPDATE = 2, PERMISSION_DELETE = 8, PERMISSION_SHARE = 16;
	}
	interface ICache {
		public function get($key);
		public function set($key, $value, $ttl);
	}
	interface ICacheFactory {
		public function createDistributed(string $prefix = ''): ICache;
	}
}

namespace OCP\AppFramework {
	class Controller {
		public function __construct($app, $request) {}
	}
	class Http {
		public const STATUS_UNAUTHORIZED = 401, STATUS_BAD_REQUEST = 400, STATUS_FORBIDDEN = 403, STATUS_NOT_FOUND = 404, STATUS_INTERNAL_SERVER_ERROR = 500, STATUS_SERVICE_UNAVAILABLE = 503;
	}
}

namespace OCP\AppFramework\Http {
	class DataResponse {
		public function __construct(public $data, public $status = 200) {}
		public function getStatus() { return $this->status; }
		public function getData() { return $this->data; }
	}
}

namespace OCP\AppFramework\Http\Attribute {
	#[\Attribute]
	class NoAdminRequired {}
}

namespace OCP\Files {
	class NotFoundException extends \Exception {}
	class NotPermittedException extends \Exception {}
	class StorageNotAvailableException extends \Exception {}
	interface Folder {}
	interface IRootFolder {
		public function getUserFolder($uid);
	}
	interface File {
		public function isReadable();
		public function getExtension();
		public function getSize();
		public function getId();
		public function getEtag();
		public function fopen($mode);
	}
}

namespace OCP\Files\Search {
	interface ISearchOperator { public function getQueryHint(string $name, $default); public function setQueryHint(string $name, $value): void; }
	interface ISearchComparison extends ISearchOperator { public function getType(): string; public function getField(): string; public function getValue(): string|int|bool|\DateTime|array; public function getExtra(): string; }
	interface ISearchBinaryOperator extends ISearchOperator { public function getType(); public function getArguments(); }
	interface ISearchOrder { const DIRECTION_DESCENDING = 'desc'; public function getDirection(): string; public function getField(): string; public function getExtra(): string; public function sortFileInfo(\OCP\Files\FileInfo $a, \OCP\Files\FileInfo $b): int; }
	interface ISearchQuery { public function getSearchOperation(); public function getLimit(); public function getOffset(); public function getOrder(); public function getUser(); public function limitToHome(): bool; public function getSelectFields(): array; }
}

namespace CoCalculatorFavoritesTests {
	use OCA\CoCalculator\Controller\SettingsController;
	use OCA\CoCalculator\Controller\SheetController;
	use OCA\CoCalculator\Service\FavoriteService;
	use OCA\CoCalculator\Service\SheetAppearanceService;
	use OCA\CoCalculator\Service\StorageFolderService;

	require_once dirname(__DIR__, 2) . '/lib/Service/FavoriteService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/StorageFolderService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/SheetAppearanceService.php';
	require_once dirname(__DIR__, 2) . '/lib/Service/SheetSearchQuery.php';
	require_once dirname(__DIR__, 2) . '/lib/Controller/SettingsController.php';
	require_once dirname(__DIR__, 2) . '/lib/Controller/SheetController.php';

	$check = static function (bool $condition, string $message): void {
		if (!$condition) {
			throw new \RuntimeException($message);
		}
	};

	class MemoryFile implements \OCP\Files\File {
		public function __construct(
			public int $id,
			public string $name,
			public string $path,
			public string $extension = 'cocalc',
			public bool $readable = true,
			public int $mtime = 100,
		) {}
		public function isReadable() { return $this->readable; }
		public function getExtension() { return $this->extension; }
		public function getSize() { return 64; }
		public function getId() { return $this->id; }
		public function getEtag() { return 'etag-' . $this->id; }
		public function getPermissions() { return 31; }
		public function getPath() { return $this->path; }
		public function getName() { return $this->name; }
		public function getMTime() { return $this->mtime; }
		public function getOwner() { return null; }
		public function getInternalPath() { return ltrim($this->path, '/'); }
		public function isUpdateable() { return true; }
		public function isDeletable() { return true; }
		public function getStorage() { return new class { public function instanceOfStorage($type) { return false; } public function getId() { return 'disk'; } }; }
		public function fopen($mode) {
			$stream = fopen('php://temp', 'w+');
			fwrite($stream, '{"format":"cocalculator","version":12}');
			rewind($stream);
			return $stream;
		}
	}

	class MemoryTags implements \OCP\ITags {
		/** @var array<int, int|string> */
		public array $favorites = [];
		public int $addCalls = 0;
		public int $removeCalls = 0;
		public function getFavorites() { return $this->favorites; }
		public function addToFavorites($objid) {
			if (in_array($objid, $this->favorites, true)) {
				throw new \RuntimeException('Duplicate favorite row inserted');
			}
			$this->addCalls++;
			$this->favorites[] = (int)$objid;
			return true;
		}
		public function removeFromFavorites($objid) {
			$this->removeCalls++;
			$this->favorites = array_values(array_filter(
				$this->favorites,
				static fn ($id): bool => (string)$id !== (string)$objid
			));
			return true;
		}
	}

	class MemoryTagManager implements \OCP\ITagManager {
		/** @var array<string, MemoryTags> */
		public array $byUser = [];
		public function load($type, $defaultTags = [], $includeShared = false, $userId = null) {
			if ($type !== 'files') {
				throw new \RuntimeException('Expected files tagger');
			}
			$uid = (string)$userId;
			return $this->byUser[$uid] ??= new MemoryTags();
		}
	}

	class MemoryConfig implements \OCP\IConfig {
		/** @var array<string, string> */
		public array $values = [];
		private function key($userId, $appName, $key): string {
			return $userId . '|' . $appName . '|' . $key;
		}
		public function getUserValue($userId, $appName, $key, $default = '') {
			return $this->values[$this->key($userId, $appName, $key)] ?? $default;
		}
		public function setUserValue($userId, $appName, $key, $value) {
			$this->values[$this->key($userId, $appName, $key)] = (string)$value;
		}
		public function deleteUserValue($userId, $appName, $key) {
			unset($this->values[$this->key($userId, $appName, $key)]);
		}
	}

	class MemoryFolder implements \OCP\Files\Folder {
		/** @var array<string, mixed> */
		public array $children = [];
		public ?\Closure $searchFn = null;
		public function __construct(
			public array $files = [],
			public array $search = [],
			public bool $readable = true,
			public bool $creatable = true,
		) {}
		public ?\Throwable $lookupFailure = null;
		public function getById($id) {
			if ($this->lookupFailure !== null) throw $this->lookupFailure;
			return isset($this->files[(int)$id]) ? [$this->files[(int)$id]] : [];
		}
		public function search($query) {
			return $this->searchFn ? ($this->searchFn)($query) : $this->search;
		}
		public function get($name) {
			if (!isset($this->children[$name])) {
				throw new \OCP\Files\NotFoundException();
			}
			return $this->children[$name];
		}
		public function isReadable() { return $this->readable; }
		public function isCreatable() { return $this->creatable; }
	}

	class MemoryRoot implements \OCP\Files\IRootFolder {
		/** @var array<string, array<int, MemoryFile>> */
		public array $filesByUser = [];
		/** @var array<string, array<int, MemoryFile>> */
		public array $searchByUser = [];
		/** @var array<string, MemoryFolder> */
		public array $foldersByUser = [];
		public function userTree(string $uid): MemoryFolder {
			return $this->foldersByUser[$uid] ??= new MemoryFolder();
		}
		public function getUserFolder($uid) {
			$files = $this->filesByUser[(string)$uid] ?? [];
			$search = $this->searchByUser[(string)$uid] ?? array_values($files);
			$tree = $this->userTree((string)$uid);
			$tree->files = $files;
			$tree->search = $search;
			return $tree;
		}
	}

	$tagManager = new MemoryTagManager();
	$config = new MemoryConfig();
	$root = new MemoryRoot();
	$service = new FavoriteService($tagManager, $root, $config);

	$aliceSheet = new MemoryFile(10, 'Budget.cocalc', '/alice/files/CoCalculator/Budget.cocalc', 'cocalc', true, 300);
	$aliceOtherSheet = new MemoryFile(11, 'Haushalt.cocalc', '/alice/files/CoCalculator/Haushalt.cocalc', 'cocalc', true, 200);
	$aliceTextFile = new MemoryFile(12, 'Notes.txt', '/alice/files/Notes.txt', 'txt', true, 100);
	$aliceRevoked = new MemoryFile(13, 'Secret.cocalc', '/alice/files/Secret.cocalc', 'cocalc', false, 150);
	$bobSheet = new MemoryFile(20, 'Bob.cocalc', '/bob/files/CoCalculator/Bob.cocalc', 'cocalc', true, 400);

	$root->filesByUser['alice'] = [
		10 => $aliceSheet,
		11 => $aliceOtherSheet,
		12 => $aliceTextFile,
		13 => $aliceRevoked,
	];
	$root->filesByUser['bob'] = [
		20 => $bobSheet,
	];

	// 1. One-time legacy migration into Nextcloud native favorites.
	$config->setUserValue('alice', 'cocalculator', 'pinned_file_ids', json_encode(['10', '12', '13', '999']));
	$tagManager->load('files', [], false, 'alice')->favorites = [12, 11];
	$migratedIds = $service->listFavoriteIds('alice');
	$check($migratedIds === ['12', '11', '10'], 'Migration must add readable legacy .cocalc sheets while keeping existing native favorites.');
	$check($config->getUserValue('alice', 'cocalculator', 'favorites_migrated', 'no') === 'yes', 'Migration flag must be stored once completed.');
	$check($config->getUserValue('alice', 'cocalculator', 'pinned_file_ids', 'missing') === 'missing', 'Legacy pinned_file_ids preference must be deleted after migration.');

	// Repeating after unfavoriting in Nextcloud Files must not resurrect legacy pins.
	$tagManager->load('files', [], false, 'alice')->removeFromFavorites(10);
	$check($service->listFavoriteIds('alice') === ['11', '12'] || $service->listFavoriteIds('alice') === ['12', '11'], 'Unfavorited native items must stay removed without re-migration.');

	// 2. Native favorite updates from CoCalculator stay idempotent and reflect external Files changes.
	$aliceTags = $tagManager->load('files', [], false, 'alice');
	$callsBefore = $aliceTags->addCalls;
	$afterAdd = $service->setFavorite('alice', '10', true);
	$check(in_array('10', $afterAdd ?? [], true) && $aliceTags->addCalls === $callsBefore + 1, 'Favoriting must update Nextcloud native favorites.');
	$service->setFavorite('alice', '10', true);
	$check($aliceTags->addCalls === $callsBefore + 1, 'Favoriting an already favorited sheet must be idempotent without duplicate inserts.');

	$removeBefore = $aliceTags->removeCalls;
	$afterRemove = $service->setFavorite('alice', '10', false);
	$check(!in_array('10', $afterRemove ?? [], true) && $aliceTags->removeCalls === $removeBefore + 1, 'Unfavoriting must remove the sheet from Nextcloud native favorites.');
	$service->setFavorite('alice', '10', false);
	$check($aliceTags->removeCalls === $removeBefore + 1, 'Unfavoriting an already unfavorited sheet must be idempotent.');

	// Simulate external favorite toggle directly in Nextcloud Files.
	$aliceTags->addToFavorites(10);
	$check(in_array('10', $service->listFavoriteIds('alice'), true), 'Files favorite changes must appear immediately in CoCalculator.');
	$check($service->listFavoriteIds('bob') === [], 'Favorites must remain isolated per Nextcloud account.');

	// 3. SettingsController authorization, validation, and non-sheet rejection.
	$session = new class implements \OCP\IUserSession {
		public ?string $uid = 'alice';
		public function getUser() {
			if ($this->uid === null) return null;
			$uid = $this->uid;
			return new class($uid) implements \OCP\IUser {
				public function __construct(private string $uid) {}
				public function getUID() { return $this->uid; }
			};
		}
	};
	$l10n = require __DIR__ . '/fixtures/l10n.php';
	$storageFolderService = new StorageFolderService($config, $root, $l10n);
	$settingsController = new SettingsController('cocalculator', new class implements \OCP\IRequest {}, $config, $session, $service, $storageFolderService, $l10n);

	$check($settingsController->setPin('12', true)->getStatus() === 404, 'Non-.cocalc files must be rejected with 404.');
	$check($settingsController->setPin('13', true)->getStatus() === 404, 'Unreadable .cocalc sheets must be rejected with 404.');
	$check($settingsController->setPin('20', true)->getStatus() === 404, 'Another user\'s file must not be favoritable.');
	$check($settingsController->setPin('0', true)->getStatus() === 400, 'Invalid file IDs must return 400.');

	$session->uid = null;
	$check($settingsController->setPin('10', true)->getStatus() === 401, 'Unauthenticated requests must return 401.');
	$session->uid = 'alice';

	$getData = $settingsController->get()->getData();
	$check(in_array('10', $getData['pinned_file_ids'], true) && in_array('11', $getData['pinned_file_ids'], true), 'Settings endpoint must expose current native favorites.');
	$check($getData['storage_folder'] === '/CoCalculator', 'Settings endpoint must default storage_folder to /CoCalculator.');

	// 3b. SettingsController storageFolder validation, permission checks, and persistence.
	$aliceTree = $root->userTree('alice');
	$aliceTree->children['Notes.txt'] = $aliceTextFile;
	$readOnlyFolder = $aliceTree->children['NurLesen'] = new MemoryFolder([], [], true, false);
	$docsFolder = $aliceTree->children['Dokumente'] = new MemoryFolder([], [], true, true);
	$docsFolder->children['Rechnen'] = new MemoryFolder([], [], true, true);

	foreach (['', '/', '../outside', 'a\\b', 'Notes.txt'] as $badFolder) {
		$check($settingsController->save(storageFolder: $badFolder)->getStatus() === 400, "Invalid storage folder {$badFolder} must return 400.");
	}
	$check($settingsController->save(storageFolder: '/Fehlt')->getStatus() === 404, 'Missing custom storage folder must return 404.');
	$check($settingsController->save(storageFolder: '/NurLesen')->getStatus() === 403, 'Read-only storage folder must return 403.');

	$savedCustom = $settingsController->save(storageFolder: '/Dokumente/Rechnen/');
	$check($savedCustom->getStatus() === 200 && $savedCustom->getData()['storage_folder'] === '/Dokumente/Rechnen', 'Valid nested writable folder must persist and normalize.');
	$check($settingsController->get()->getData()['storage_folder'] === '/Dokumente/Rechnen', 'GET settings must return persisted custom storage_folder.');

	$savedOther = $settingsController->save(themeMode: 'dark');
	$check($savedOther->getStatus() === 200 && $savedOther->getData()['storage_folder'] === '/Dokumente/Rechnen', 'Saving other settings with omitted storageFolder preserves stored folder.');

	$resetDefault = $settingsController->save(storageFolder: '/CoCalculator');
	$check($resetDefault->getStatus() === 200 && $resetDefault->getData()['storage_folder'] === '/CoCalculator', 'Resetting to /CoCalculator before folder creation must succeed.');

	$session->uid = 'bob';
	$savedBob = $settingsController->save(themeMode: 'light', storageFolder: '/CoCalculator');
	$check($savedBob->getStatus() === 200 && $savedBob->getData()['storage_folder'] === '/CoCalculator', 'Saving settings when default /CoCalculator does not exist yet must succeed.');
	$session->uid = 'alice';

	// 4. SheetController filters favoriteFileIds to visible sheets and retains old favorites on search truncation.
	$cacheFactory = new class implements \OCP\ICacheFactory {
		public function createDistributed(string $prefix = ''): \OCP\ICache {
			return new class implements \OCP\ICache {
				public function get($key) { return null; }
				public function set($key, $value, $ttl) {}
			};
		}
	};
	require_once dirname(__DIR__, 2) . '/lib/Service/TagService.php';
	$systemTagManager = new class implements \OCP\SystemTag\ISystemTagManager {
		public function getAllTags($visibilityFilter = null, $nameSearchPattern = null): array { return []; }
		public function createTag(string $tagName, bool $userVisible, bool $userAssignable, ?\OCP\IUser $user = null): \OCP\SystemTag\ISystemTag { throw new \RuntimeException('Unused'); }
		public function canUserAssignTag(\OCP\SystemTag\ISystemTag $tag, ?\OCP\IUser $user): bool { return false; }
		public function canUserCreateTag(?\OCP\IUser $user): bool { return false; }
		public function canUserSeeTag(\OCP\SystemTag\ISystemTag $tag, ?\OCP\IUser $user): bool { return false; }
	};
	$systemTagMapper = new class implements \OCP\SystemTag\ISystemTagObjectMapper {
		public function getTagIdsForObjects($objIds, string $objectType): array { return []; }
		public function assignTags(string $objId, string $objectType, $tagIds) {}
		public function unassignTags(string $objId, string $objectType, $tagIds) {}
	};
	$aliceCoCalc = $aliceTree->children['CoCalculator'] = new MemoryFolder([], [], true, true);
	$aliceCoCalc->searchFn = static fn () => $root->searchByUser['alice'] ?? [];

	$sheetController = new SheetController(
		'cocalculator',
		new class implements \OCP\IRequest {},
		$root,
		$session,
		$service,
		new SheetAppearanceService($cacheFactory),
		new \OCA\CoCalculator\Service\TagService($systemTagManager, $systemTagMapper, $root, $l10n),
		$logger = new class implements \Psr\Log\LoggerInterface {
			public array $errors = [];
			public function error($message, $context = []) { $this->errors[] = $context; }
		},
		$storageFolderService,
		$l10n,
	);

	// Empty search list, <= 500 -> favoriteFileIds excludes non-sheet #12 and unseen #10/#11 when not returned.
	$root->searchByUser['alice'] = [$aliceSheet, $aliceTextFile];
	$listResponse = $sheetController->index()->getData();
	$check($listResponse['favoriteFileIds'] === ['10'], 'Sheet listing favoriteFileIds must include only visible .cocalc sheets.');

	// Simulate truncated (> 500) search where old favorite #11 wasn't in the recent search slice.
	$bulkSearch = [$aliceSheet];
	for ($i = 1000; $i < 1500; $i++) {
		$f = new MemoryFile($i, "Bulk-{$i}.cocalc", "/alice/files/CoCalculator/Bulk-{$i}.cocalc", 'cocalc', true, $i);
		$root->filesByUser['alice'][$i] = $f;
		$bulkSearch[] = $f;
	}
	$root->searchByUser['alice'] = $bulkSearch;
	$truncatedResponse = $sheetController->index()->getData();
	$check($truncatedResponse['truncated'] === true, 'Overflowing recent listing must flag truncated.');
	$returnedIds = array_column($truncatedResponse['sheets'], 'fileId');
	$check(in_array('11', $returnedIds, true), 'Older native favorite .cocalc sheets must survive the 500-sheet truncation limit.');
	$check($truncatedResponse['favoriteFileIds'] === ['11', '10'], 'favoriteFileIds must preserve order for all returned favorite sheets.');
	$check($truncatedResponse['favoritesComplete'] === true, 'A partial library may already include every favorite.');
	$smallPage = $sheetController->index(limit: 1)->getData();
	$check($smallPage['favoritesComplete'] === false && $smallPage['nextCursor'] !== null, 'Favorites beyond the page limit still require pagination.');

	// Switching storage_folder scopes index() sheets and favoriteFileIds strictly to the selected folder while keeping show() open for Files.
	$fotosFolder = $aliceTree->children['Fotos'] = new MemoryFolder([], [], true, true);
	$aliceTree->children['Fotos2'] = new MemoryFolder([], [], true, true);
	$fotosSheet = new MemoryFile(30, 'Kamera.cocalc', '/alice/files/Fotos/Kamera.cocalc', 'cocalc', true, 500);
	$fotos2Sheet = new MemoryFile(31, 'Sibling.cocalc', '/alice/files/Fotos2/Sibling.cocalc', 'cocalc', true, 600);
	$root->filesByUser['alice'][30] = $fotosSheet;
	$root->filesByUser['alice'][31] = $fotos2Sheet;
	$fotosFolder->search = [$fotosSheet, $fotos2Sheet, $aliceSheet];
	$aliceTags->addToFavorites(30);
	$check($settingsController->save(storageFolder: '/Fotos')->getStatus() === 200, 'Switching storage folder to Fotos must succeed.');

	$fotosListing = $sheetController->index()->getData();
	$check(array_column($fotosListing['sheets'], 'fileId') === ['30'], 'Listing under Fotos must exclude sheets from CoCalculator and lookalike Fotos2.');
	$check($fotosListing['favoriteFileIds'] === ['30'], 'Listing under Fotos must exclude favorites outside Fotos.');

	$externalShow = $sheetController->show('10');
	$check($externalShow->getStatus() === 200 && $externalShow->getData()['path'] === '/CoCalculator/Budget.cocalc', 'Direct show() by file ID must still open external .cocalc files from Nextcloud Files.');

	$check($sheetController->show('999')->getStatus() === 404, 'Missing sheet must return 404.');
	foreach ([new \OCP\Files\NotFoundException(), new \OCP\Files\NotPermittedException()] as $exception) {
		$aliceTree->lookupFailure = $exception;
		$check($sheetController->show('10')->getStatus() === 404, 'Inaccessible sheet must return 404.');
	}
	$check($logger->errors === [], 'Normal missing and unreadable files must not log errors.');
	foreach ([500 => new \RuntimeException(), 503 => new \OCP\Files\StorageNotAvailableException()] as $status => $exception) {
		$aliceTree->lookupFailure = $exception;
		$check($sheetController->show('10')->getStatus() === $status, 'Unexpected storage failure must retain its HTTP status.');
		$check(end($logger->errors)['exception'] === $exception, 'Storage failure must be logged.');
	}
	$aliceTree->lookupFailure = null;

	// Fresh user without existing CoCalculator directory returns empty list without external leaks.
	$session->uid = 'bob';
	$bobEmpty = $sheetController->index()->getData();
	$check($bobEmpty === ['sheets' => [], 'favoriteFileIds' => [], 'truncated' => false], 'Missing configured root folder must return an empty listing and no external favorites.');
	$session->uid = 'alice';

	echo "Native favorites PHP behavior passed.\n";
}

namespace OCP\SystemTag {
	interface ISystemTag {
		public function getId(): string;
		public function getName(): string;
		public function isUserVisible(): bool;
		public function isUserAssignable(): bool;
		public function getColor(): ?string;
	}
	interface ISystemTagManager {
		public function getAllTags($visibilityFilter = null, $nameSearchPattern = null): array;
		public function createTag(string $tagName, bool $userVisible, bool $userAssignable, ?\OCP\IUser $user = null): ISystemTag;
		public function canUserAssignTag(ISystemTag $tag, ?\OCP\IUser $user): bool;
		public function canUserCreateTag(?\OCP\IUser $user): bool;
		public function canUserSeeTag(ISystemTag $tag, ?\OCP\IUser $user): bool;
	}
	interface ISystemTagObjectMapper {
		public function getTagIdsForObjects($objIds, string $objectType): array;
		public function assignTags(string $objId, string $objectType, $tagIds);
		public function unassignTags(string $objId, string $objectType, $tagIds);
	}
	class TagAlreadyExistsException extends \Exception {}
	class TagCreationForbiddenException extends \Exception {}
}
