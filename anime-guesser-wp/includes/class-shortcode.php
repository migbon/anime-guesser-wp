<?php
/**
 * Shortcode [anime_guesser] per montare la web app React in qualsiasi pagina WordPress.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class AGWP_Shortcode {
	public const TAG = 'anime_guesser';

	public static function init(): void {
		add_shortcode( self::TAG, array( __CLASS__, 'render' ) );
	}

	/**
	 * Callback dello shortcode [anime_guesser].
	 *
	 * Attributi supportati:
	 * - mode: hub | single | multi
	 * - server_url: override dell'URL Socket.io configurato in Admin
	 * - data_source: hybrid | anilist | local
	 *
	 * @param array<string, string>|string $atts Shortcode attributes.
	 */
	public static function render( $atts = array() ): string {
		$settings = AGWP_Admin_Settings::get_settings();

		$parsed = shortcode_atts(
			array(
				'mode'        => (string) $settings['default_mode'],
				'server_url'  => (string) $settings['socket_server_url'],
				'data_source' => (string) $settings['data_source_mode'],
			),
			$atts,
			self::TAG
		);

		$user_data = null;
		if ( is_user_logged_in() ) {
			$current_user = wp_get_current_user();
			$user_data    = array(
				'id'          => (int) $current_user->ID,
				'displayName' => (string) $current_user->display_name,
			);
		}

		$runtime_config = array(
			'version'         => AGWP_VERSION,
			'defaultMode'     => sanitize_key( (string) $parsed['mode'] ),
			'socketServerUrl' => untrailingslashit( esc_url_raw( (string) $parsed['server_url'] ) ),
			'dataSourceMode'  => sanitize_key( (string) $parsed['data_source'] ),
			'restBaseUrl'     => untrailingslashit( esc_url_raw( rest_url( 'anime-guesser/v1' ) ) ),
			'restNonce'       => wp_create_nonce( 'wp_rest' ),
			'fallbackDataUrl' => esc_url_raw( AGWP_PLUGIN_URL . 'data/anime-fallback.json' ),
			'pluginUrl'       => esc_url_raw( AGWP_PLUGIN_URL ),
			'wpUser'          => $user_data,
		);

		AGWP_Assets::enqueue_frontend( $runtime_config );

		$config_attr = wp_json_encode( $runtime_config );
		$is_built    = file_exists( AGWP_PLUGIN_DIR . 'assets/dist/.vite/manifest.json' )
			|| file_exists( AGWP_PLUGIN_DIR . 'assets/dist/manifest.json' )
			|| file_exists( AGWP_PLUGIN_DIR . 'assets/dist/anime-guesser.js' )
			|| ( defined( 'AGWP_VITE_DEV_URL' ) && AGWP_VITE_DEV_URL );

		ob_start();
		?>
		<div
			id="anime-guesser-root"
			class="agwp-root"
			data-agwp-config="<?php echo esc_attr( false !== $config_attr ? $config_attr : '{}' ); ?>"
		>
			<?php if ( ! $is_built ) : ?>
				<div style="padding:16px;border:1px solid #334155;border-radius:12px;background:#0f172a;color:#e2e8f0;font-family:sans-serif;">
					<strong>Anime Guesser WP:</strong>
					<?php esc_html_e( 'Bundle frontend non trovato in assets/dist/. Esegui "npm run build" dentro anime-guesser-wp/frontend.', 'anime-guesser-wp' ); ?>
				</div>
			<?php endif; ?>
		</div>
		<?php
		return (string) ob_get_clean();
	}
}
