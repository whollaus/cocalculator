<?php

declare(strict_types=1);

$root = dirname(__DIR__, 2);
$failures = [];

function source(string $path): string {
	$value = file_get_contents($path);
	if ($value === false) {
		throw new RuntimeException('Could not read ' . $path);
	}
	return $value;
}

function expect(bool $condition, string $message): void {
	global $failures;
	if (!$condition) {
		$failures[] = $message;
	}
}

$routes = require $root . '/appinfo/routes.php';
$names = array_column($routes['routes'] ?? [], 'name');
foreach (['page#index', 'sheet#index', 'sheet#show', 'settings#get', 'settings#save', 'settings#setPin'] as $name) {
	expect(in_array($name, $names, true), 'Missing route: ' . $name);
}

$sheet = source($root . '/lib/Controller/SheetController.php');
expect(!str_contains($sheet, 'OCA\\FilesReminders\\'), 'Sheet listing must not depend on private Files Reminders classes.');
expect(str_contains($sheet, 'getUserFolder($userId)'), 'Sheet lookup must stay inside the authenticated user view.');
expect(str_contains($sheet, '$this->storageFolder->resolveRoot(') && str_contains($sheet, 'isInStorageFolder(') && str_contains($sheet, '->search(new SheetSearchQuery('), 'Sheet listing must scope search to the configured storage folder via StorageFolderService while show() resolves by file ID.');
expect(str_contains($sheet, 'getUserFolder($userId)->getById('), 'Direct sheet metadata lookup by ID must remain available for files opened from Nextcloud Files.');
expect(!str_contains($sheet, 'MAX_FILES_VISITED'), 'Large unrelated file collections must not truncate the sheet listing.');
expect(str_contains($sheet, '$node->isReadable()'), 'Sheet metadata requires readable files.');
expect(str_contains($sheet, "strtolower(\$file->getExtension()) === 'cocalc'"), 'Only .cocalc files may be returned.');
expect(!str_contains($sheet, 'getContent()'), 'The metadata controller must not serve or parse document bodies.');

$settings = source($root . '/lib/Controller/SettingsController.php');
expect(str_contains($sheet, "preg_match('/^[1-9]\\d{0,19}$/', \$fileId)") && str_contains($sheet, 'FILTER_VALIDATE_INT'), 'SheetController::show must validate positive integer file ids.');
expect(str_contains($settings, "private const APP_ID = 'cocalculator'"), 'Settings must use the CoCalculator app id.');
expect(str_contains($settings, "preg_match('/^[1-9]\\d{0,19}$/', \$value)") && str_contains($settings, 'FILTER_VALIDATE_INT'), 'Stored file ids must be validated as positive integers.');
expect(str_contains($settings, "in_array(\$sheetSort, ['date', 'name'], true)") && str_contains($settings, "'sheet_sort' => \$sheetSort"), 'Settings must validate and persist sheet_sort.');
expect(str_contains($settings, '$this->favorites->setFavorite($userId, $fileId, $pinned)'), 'Settings favorite updates must delegate to FavoriteService.');
expect(str_contains($settings, '$this->storageFolder->assertSelectable($userId, $normalizedFolder)') && str_contains($settings, "'storage_folder' => \$this->storageFolder->pathForUser(\$userId)"), 'Settings must validate and return storage_folder via StorageFolderService.');
expect(str_contains($settings, 'examples_initialized') && str_contains($settings, '?bool $examplesInitialized = null'), 'Settings must persist and return examples_initialized.');

$storageFolder = source($root . '/lib/Service/StorageFolderService.php');
expect(str_contains($storageFolder, 'normalize(') && str_contains($storageFolder, 'isCreatable()') && str_contains($storageFolder, 'isReadable()'), 'StorageFolderService must normalize paths and enforce folder readability and writability.');

$favorites = source($root . '/lib/Service/FavoriteService.php');
expect(str_contains($favorites, 'ITagManager') && str_contains($favorites, 'addToFavorites(') && str_contains($favorites, 'removeFromFavorites('), 'Favorites must use Nextcloud native ITagManager favorites.');
expect(str_contains($favorites, 'getUserFolder($userId)') && str_contains($favorites, "strtolower(\$node->getExtension()) === 'cocalc'") && str_contains($favorites, '$node->isReadable()'), 'Native favorite updates must validate readable .cocalc files within the user folder.');

$routes = source($root . '/appinfo/routes.php');
expect(str_contains($routes, 'tag#forSheet') && str_contains($routes, 'tag#assign') && str_contains($routes, 'tag#unassign'), 'Routes must expose Sheet tag endpoints.');

$tagController = source($root . '/lib/Controller/TagController.php');
expect(!str_contains($tagController, 'NoCSRFRequired') && str_contains($tagController, '#[NoAdminRequired]') && str_contains($tagController, 'STATUS_UNAUTHORIZED'), 'Tag controller endpoints must require authentication and CSRF protection.');

$tagService = source($root . '/lib/Service/TagService.php');
expect(str_contains($tagService, 'getUserFolder($userId)') && str_contains($tagService, "strtolower(\$node->getExtension()) === 'cocalc'") && str_contains($tagService, '$node->isReadable()') && str_contains($tagService, 'PERMISSION_UPDATE') && str_contains($tagService, 'canUserSeeTag(') && str_contains($tagService, 'canUserAssignTag('), 'TagService must enforce user-folder .cocalc readability, PERMISSION_UPDATE, and Nextcloud SystemTag visibility/assignment permissions.');

$application = source($root . '/lib/AppInfo/Application.php');
expect(str_contains($application, 'LoadAdditionalScriptsEvent'), 'The Files integration must be registered.');

$pageController = source($root . '/lib/Controller/PageController.php');
expect(str_contains($pageController, 'LoadSidebar::class') && str_contains($pageController, "isEnabledForUser('files_reminders')"), 'PageController must dispatch LoadSidebar and expose files_reminders availability.');

if ($failures !== []) {
	fwrite(STDERR, implode("\n", $failures) . "\n");
	exit(1);
}

echo "PHP contracts passed.\n";
require __DIR__ . '/sheet-icons.php';
