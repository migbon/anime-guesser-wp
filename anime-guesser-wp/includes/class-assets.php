<?php
/**
 * Gestione caricamento selettivo degli asset compilati da Vite (JS/CSS).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class AGWP_Assets {
	private const HANDLE_JS  = 'agwp-app-js';
	private const HANDLE_CSS = 'agwp-app-css';

	/**
	 * Impedisce il doppio enqueue sulla stessa pagina.
	 */
	private static bool $enqueued = false;

	public static function init(): void {
		add_filter( 'script_loader_tag', array( __CLASS__, 'mark_module_script' ), 10, 3 );
	}

	/**
	 * Aggiunge type="module" allo script generato da Vite.
	 */
	public static function mark_module_script( string $tag, string $handle, string $src ): string {
		if ( self::HANDLE_JS !== $handle ) {
			return $tag;
		}

		if ( false !== strpos( $tag, 'type=' ) ) {
			return preg_replace( '/type=(["\']).*?\1/', 'type="module"', $tag ) ?? $tag;
		}

		return str_replace( '<script ', '<script type="module" ', $tag );
	}

	/**
	 * Carica i bundle Vite e inietta la configurazione runtime per React.
	 *
	 * @param array<string, mixed> $runtime_config Configuration passed to window.animeGuesserConfig.
	 */
	public static function enqueue_frontend( array $runtime_config ): void {
		if ( self::$enqueued ) {
			return;
		}
		self::$enqueued = true;

		// Supporto opzionale a Vite dev server in sviluppo locale tramite wp-config.php:
		// define( 'AGWP_VITE_DEV_URL', 'http://localhost:5173' );
		if ( defined( 'AGWP_VITE_DEV_URL' ) && AGWP_VITE_DEV_URL ) {
			$dev_url = untrailingslashit( (string) AGWP_VITE_DEV_URL );
			wp_enqueue_script(
				self::HANDLE_JS,
				$dev_url . '/src/main.tsx',
				array(),
				null,
				true
			);
			self::inject_config( self::HANDLE_JS, $runtime_config );
			return;
		}

		$manifest = self::read_manifest();
		$entry    = $manifest['src/main.tsx'] ?? null;

		if ( is_array( $entry ) && ! empty( $entry['file'] ) ) {
			$dist_url = AGWP_PLUGIN_URL . 'assets/dist/';

			if ( ! empty( $entry['css'] ) && is_array( $entry['css'] ) ) {
				foreach ( $entry['css'] as $idx => $css_file ) {
					wp_enqueue_style(
						self::HANDLE_CSS . '-' . $idx,
						$dist_url . ltrim( (string) $css_file, '/' ),
						array(),
						AGWP_VERSION
					);
				}
			}

			wp_enqueue_script(
				self::HANDLE_JS,
				$dist_url . ltrim( (string) $entry['file'], '/' ),
				array(),
				AGWP_VERSION,
				true
			);

			self::inject_config( self::HANDLE_JS, $runtime_config );
			return;
		}

		// Fallback nel caso la build Vite usi nomi fissi o non sia ancora stata compilata.
		$fallback_js  = AGWP_PLUGIN_DIR . 'assets/dist/anime-guesser.js';
		$fallback_css = AGWP_PLUGIN_DIR . 'assets/dist/anime-guesser.css';

		if ( file_exists( $fallback_css ) ) {
			wp_enqueue_style(
				self::HANDLE_CSS,
				AGWP_PLUGIN_URL . 'assets/dist/anime-guesser.css',
				array(),
				AGWP_VERSION
			);
		}

		if ( file_exists( $fallback_js ) ) {
			wp_enqueue_script(
				self::HANDLE_JS,
				AGWP_PLUGIN_URL . 'assets/dist/anime-guesser.js',
				array(),
				AGWP_VERSION,
				true
			);
			self::inject_config( self::HANDLE_JS, $runtime_config );
		}
	}

	private static function inject_config( string $handle, array $runtime_config ): void {
		$json = wp_json_encode( $runtime_config );
		if ( false === $json ) {
			return;
		}
		wp_add_inline_script(
			$handle,
			'window.animeGuesserConfig = ' . $json . ';',
			'before'
		);
	}

	/**
	 * Legge il manifest generato da Vite in assets/dist/.vite/manifest.json o assets/dist/manifest.json.
	 *
	 * @return array<string, mixed>
	 */
	private static function read_manifest(): array {
		$candidates = array(
			AGWP_PLUGIN_DIR . 'assets/dist/.vite/manifest.json',
			AGWP_PLUGIN_DIR . 'assets/dist/manifest.json',
		);

		foreach ( $candidates as $path ) {
			if ( file_exists( $path ) ) {
				$raw = file_get_contents( $path );
				if ( false !== $raw ) {
					$decoded = json_decode( $raw, true );
					if ( is_array( $decoded ) ) {
						return $decoded;
					}
				}
			}
		}

		return array();
	}
}
