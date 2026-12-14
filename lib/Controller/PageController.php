<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Controller;

use OCP\App\IAppManager;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\IRequest;
use OCP\IURLGenerator;

class PageController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private IURLGenerator $urlGenerator,
		private IEventDispatcher $eventDispatcher,
		private IAppManager $appManager,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(): TemplateResponse {
		\OCP\Util::addTranslations('cocalculator');
		\OCP\Util::addStyle('cocalculator', 'cocalculator-main');
		\OCP\Util::addScript('cocalculator', 'cocalculator-main');
		if (class_exists(\OCA\Files\Event\LoadSidebar::class)) {
			$this->eventDispatcher->dispatchTyped(new \OCA\Files\Event\LoadSidebar());
		}
		$filesRemindersEnabled = false;
		try {
			$filesRemindersEnabled = $this->appManager->isEnabledForUser('files_reminders') === true;
		} catch (\Throwable) {
		}
		$iconUrl = $this->urlGenerator->imagePath('cocalculator', 'app.svg');
		\OCP\Util::addHeader('link', ['rel' => 'icon', 'type' => 'image/svg+xml', 'href' => $iconUrl]);
		\OCP\Util::addHeader('link', ['rel' => 'apple-touch-icon', 'href' => $iconUrl]);

		return new TemplateResponse('cocalculator', 'index', [
			'filesRemindersEnabled' => $filesRemindersEnabled,
		]);
	}
}
