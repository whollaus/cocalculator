<?php

declare(strict_types=1);

namespace OCP;

interface IL10N {
	public function t(string $text): string;
}

return new class implements IL10N {
	public function t(string $text): string {
		return $text;
	}
};
