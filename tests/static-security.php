<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$failures = [];
$read = static fn (string $path): string => (string)file_get_contents($root . '/' . $path);
$expect = static function (bool $condition, string $message) use (&$failures): void {
	if (!$condition) {
		$failures[] = $message;
	}
};

$settings = $read('lib/Controller/SettingsController.php');
$storageFolder = $read('lib/Service/StorageFolderService.php');
$sheet = $read('lib/Controller/SheetController.php');
$favorites = $read('lib/Service/FavoriteService.php');
$page = $read('lib/Controller/PageController.php');
$files = $read('src/services/files.js');
$currency = $read('lib/Controller/CurrencyController.php');
$rates = $read('lib/Service/CurrencyRateService.php');
$expect(!str_contains($currency, 'NoCSRFRequired') && str_contains($currency, '$this->userSession->getUser()') && str_contains($currency, 'UserRateLimit'), 'Currency refreshes require authentication, CSRF and rate limiting.');
$expect(str_contains($rates, "'allow_redirects' => false") && !str_contains($rates, "'verify' => false") && str_contains($rates, 'https://api.frankfurter.dev/v2/rates?base=EUR&expand=providers'), 'Exchange data uses one fixed verified HTTPS endpoint without redirects.');

$expect(!str_contains($settings, 'NoCSRFRequired'), 'The settings write endpoint must keep CSRF protection.');
$expect(!str_contains($sheet, 'NoCSRFRequired'), 'File metadata endpoints must keep the normal authenticated request protections.');
$expect(substr_count($page, 'NoCSRFRequired') === 2, 'Only the read-only page route may opt out of CSRF.');
$expect(str_contains($settings, '$this->userSession->getUser()'), 'Settings must use the authenticated user.');
$expect(str_contains($settings, 'NotPermittedException') && str_contains($settings, 'STATUS_FORBIDDEN') && str_contains($storageFolder, 'getUserFolder($userId)') && str_contains($storageFolder, 'isReadable()') && str_contains($storageFolder, 'isCreatable()'), 'Configured storage folder updates must enforce path normalization and user-folder readability/creatibility.');
$expect(str_contains($sheet, '$this->userSession->getUser()'), 'Sheet metadata must use the authenticated user.');
$expect(str_contains($sheet, '(int)$fileId'), 'File lookup must use a validated integer file id.');
$expect(str_contains($favorites, 'getUserFolder($userId)') && str_contains($favorites, "strtolower(\$node->getExtension()) === 'cocalc'") && str_contains($favorites, '$node->isReadable()'), 'Native favorite updates must validate readable .cocalc files inside the authenticated user view.');

$tagController = $read('lib/Controller/TagController.php');
$tagService = $read('lib/Service/TagService.php');
$folderController = $read('lib/Controller/FolderController.php');
$appearance = $read('lib/Service/SheetAppearanceService.php');
$uploadListener = $read('lib/Listener/BufferSheetUploadListener.php');
$searchQuery = $read('lib/Service/SheetSearchQuery.php');
$expect(!str_contains($folderController, 'NoCSRFRequired') && str_contains($folderController, '#[NoAdminRequired]') && str_contains($folderController, '$this->userSession->getUser()'), 'FolderController endpoints must require authentication, user scoping, and CSRF protection.');
$expect(!str_contains($tagController, 'NoCSRFRequired') && str_contains($tagController, '$this->userSession->getUser()'), 'TagController endpoints must require an authenticated Nextcloud user and CSRF protection.');
$expect(str_contains($tagService, 'getUserFolder($userId)') && str_contains($tagService, 'PERMISSION_UPDATE') && str_contains($tagService, 'canUserSeeTag(') && str_contains($tagService, 'canUserAssignTag(') && str_contains($tagService, "preg_match('/^#[0-9a-fA-F]{6}$/'"), 'TagService must enforce file ownership/permissions, SystemTag visibility/assignability, and strict hex color sanitization.');
$expect(str_contains($appearance, 'canSeeContent()') && str_contains($appearance, 'MAX_BYTES'), 'SheetAppearanceService must enforce share content permissions and size limits.');
$expect(str_contains($uploadListener, 'MAX_BYTES') && str_contains($uploadListener, 'json_validate('), 'BufferSheetUploadListener must enforce upload byte limits and JSON validation.');
$expect(!preg_match('/\b(SELECT|INSERT|UPDATE|DELETE)\b/i', $searchQuery), 'SheetSearchQuery must use Nextcloud ISearchQuery contracts instead of raw SQL.');
$expect(str_contains($files, "'If-Match'"), 'Existing writes and destructive operations require ETag preconditions.');
$expect(str_contains($files, "'If-None-Match': '*'"), 'New files must never overwrite an existing path.');
$expect(str_contains($files, 'overwrite: false'), 'Create and rename operations must disable overwrite.');

foreach (['lib', 'appinfo', 'templates'] as $directory) {
	$iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root . '/' . $directory));
	foreach ($iterator as $file) {
		if (!$file->isFile() || $file->getExtension() !== 'php') continue;
		$content = (string)file_get_contents($file->getPathname());
		$expect(!preg_match('/\b(?:eval|shell_exec|passthru|proc_open|exec|system|popen|unserialize)\s*\(/i', $content), 'Forbidden execution/deserialization primitive in ' . $file->getPathname());
		if ($directory === 'lib') {
			$expect(!str_contains($content, 'PublicPage'), 'Unexpected PublicPage attribute in ' . $file->getPathname());
		}
	}
}

if ($failures !== []) {
	fwrite(STDERR, implode("\n", $failures) . "\n");
	exit(1);
}

echo "Static security contracts passed.\n";
