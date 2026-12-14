<?php

declare(strict_types=1);

namespace OCA\CoCalculator\Listener;

use OCA\DAV\Events\SabrePluginAddEvent;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use Sabre\DAV\Exception\BadRequest;
use Sabre\HTTP\RequestInterface;

/** @template-implements IEventListener<SabrePluginAddEvent> */
final class BufferSheetUploadListener implements IEventListener {
	// Includes the base64 envelope of a client-encrypted 1 MB sheet.
	private const MAX_BYTES = 1_400_000;

	public function handle(Event $event): void {
		if ($event instanceof SabrePluginAddEvent) {
			$event->getServer()->on('beforeMethod:PUT', $this->bufferSheet(...));
		}
	}

	public function bufferSheet(RequestInterface $request): void {
		$path = $request->getPath();
		if (!str_starts_with($path, 'files/') || !str_ends_with(strtolower($path), '.cocalc')) {
			return;
		}
		$expected = $request->getHeader('X-CoCalculator-Bytes');
		// Tabs opened before the upgrade already send conditional JSON PUTs.
		$mediaType = strtolower(trim(explode(';', (string)$request->getHeader('Content-Type'), 2)[0]));
		if ($expected === null && ($mediaType !== 'application/json'
			|| (!$request->hasHeader('If-Match') && !$request->hasHeader('If-None-Match')))) {
			return;
		}

		$length = $request->getHeader('Content-Length');
		foreach ([$expected, $length] as $declared) {
			if ($declared !== null && (!ctype_digit($declared) || (int)$declared > self::MAX_BYTES)) {
				throw new BadRequest('Invalid CoCalculator upload length.');
			}
		}

		// Some NC storage backends open the canonical file before consuming the
		// request body. Hand DAV a complete local body, never the client stream.
		$source = stream_get_contents($request->getBodyAsStream(), self::MAX_BYTES + 1);
		if ($source === false || strlen($source) > self::MAX_BYTES
			|| ($expected !== null && strlen($source) !== (int)$expected)
			|| ($length !== null && strlen($source) !== (int)$length)
			|| !json_validate($source)) {
			throw new BadRequest('Incomplete or invalid CoCalculator upload.');
		}
		$digest = $request->getHeader('X-CoCalculator-SHA256');
		if ($digest !== null && !hash_equals(hash('sha256', $source), $digest)) {
			throw new BadRequest('Incorrect CoCalculator upload checksum.');
		}
		// Once verified, let DAV finish the commit even if the tab disconnects
		// before the HTTP response. This setting lasts only for this PHP request.
		ignore_user_abort(true);
		$request->setBody($source);
		$request->setHeader('Content-Length', (string)strlen($source));
	}
}
