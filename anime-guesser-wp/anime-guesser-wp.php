<?php
/**
 * Plugin Name:       Anime Guesser WP
 * Plugin URI:        https://github.com/migbon/anime-guesser-wp
 * Description:       Gioco web anime multiplayer (fino a 8 giocatori) e single-player stile Aniguesser/Guess the Anime, integrabile tramite shortcode [anime_guesser].
 * Version:           0.1.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            migbon
 * License:           GPL-2.0-or-later
 * Text Domain:       anime-guesser-wp
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'AGWP_VERSION', '0.1.0' );
define( 'AGWP_PLUGIN_FILE', __FILE__ );
define( 'AGWP_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'AGWP_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

require_once AGWP_PLUGIN_DIR . 'includes/class-admin-settings.php';
require_once AGWP_PLUGIN_DIR . 'includes/class-assets.php';
require_once AGWP_PLUGIN_DIR . 'includes/class-shortcode.php';
require_once AGWP_PLUGIN_DIR . 'includes/class-rest-api.php';

/**
 * Bootstrap del plugin.
 */
final class AGWP_Plugin {
	/**
	 * Singleton instance.
	 *
	 * @var AGWP_Plugin|null
	 */
	private static ?AGWP_Plugin $instance = null;

	public static function instance(): AGWP_Plugin {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	private function __construct() {
		AGWP_Admin_Settings::init();
		AGWP_Assets::init();
		AGWP_Shortcode::init();
		AGWP_REST_API::init();

		add_filter(
			'plugin_action_links_' . plugin_basename( AGWP_PLUGIN_FILE ),
			array( $this, 'add_settings_link' )
		);
	}

	/**
	 * Aggiunge il link rapido alle impostazioni nella pagina Plugin di WordPress.
	 *
	 * @param array<int, string> $links Existing plugin action links.
	 * @return array<int, string>
	 */
	public function add_settings_link( array $links ): array {
		$settings_url = admin_url( 'options-general.php?page=' . AGWP_Admin_Settings::PAGE_SLUG );
		$settings_link = sprintf(
			'<a href="%s">%s</a>',
			esc_url( $settings_url ),
			esc_html__( 'Impostazioni', 'anime-guesser-wp' )
		);
		array_unshift( $links, $settings_link );
		return $links;
	}

	/**
	 * Imposta opzioni predefinite all'attivazione del plugin.
	 */
	public static function activate(): void {
		if ( false === get_option( AGWP_Admin_Settings::OPTION_KEY ) ) {
			add_option(
				AGWP_Admin_Settings::OPTION_KEY,
				AGWP_Admin_Settings::get_defaults()
			);
		}
	}
}

register_activation_hook( __FILE__, array( 'AGWP_Plugin', 'activate' ) );

add_action(
	'plugins_loaded',
	static function (): void {
		AGWP_Plugin::instance();
	}
);
