<?php

declare(strict_types=1);

namespace OCA\CoCalculator\AppInfo;

use OCA\CoCalculator\Listener\BufferSheetUploadListener;
use OCA\CoCalculator\Listener\LoadFilesScriptListener;
use OCA\DAV\Events\SabrePluginAddEvent;
use OCA\Files\Event\LoadAdditionalScriptsEvent;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;

class Application extends App implements IBootstrap {
	public const APP_ID = 'cocalculator';

	public function __construct() {
		parent::__construct(self::APP_ID);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerEventListener(SabrePluginAddEvent::class, BufferSheetUploadListener::class);
		$context->registerEventListener(LoadAdditionalScriptsEvent::class, LoadFilesScriptListener::class);
	}

	public function boot(IBootContext $context): void {
	}
}
