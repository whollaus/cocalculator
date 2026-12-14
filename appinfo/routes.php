<?php

declare(strict_types=1);

return [
	'routes' => [
		['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
		['name' => 'sheet#index', 'url' => '/api/sheets', 'verb' => 'GET'],
		['name' => 'sheet#show', 'url' => '/api/sheets/{fileId}', 'verb' => 'GET'],
		['name' => 'tag#forSheet', 'url' => '/api/sheets/{fileId}/tags', 'verb' => 'GET'],
		['name' => 'tag#assign', 'url' => '/api/sheets/{fileId}/tags', 'verb' => 'POST'],
		['name' => 'tag#unassign', 'url' => '/api/sheets/{fileId}/tags/{tagId}', 'verb' => 'DELETE'],
		['name' => 'folder#index', 'url' => '/api/folders', 'verb' => 'GET'],
		['name' => 'folder#create', 'url' => '/api/folders', 'verb' => 'POST'],
		['name' => 'folder#show', 'url' => '/api/folders/{folderId}', 'verb' => 'GET'],
		['name' => 'folder#destroy', 'url' => '/api/folders/{folderId}', 'verb' => 'DELETE'],
		['name' => 'settings#get', 'url' => '/api/settings', 'verb' => 'GET'],
		['name' => 'settings#save', 'url' => '/api/settings', 'verb' => 'POST'],
		['name' => 'settings#setPin', 'url' => '/api/settings/pins', 'verb' => 'POST'],
		['name' => 'currency#status', 'url' => '/api/currencies', 'verb' => 'GET'],
		['name' => 'currency#load', 'url' => '/api/currencies', 'verb' => 'POST'],
	]
];
