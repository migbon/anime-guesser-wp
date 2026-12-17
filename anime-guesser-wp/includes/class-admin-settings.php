<?php
/**
 * Gestione pagina Impostazioni -> Anime Guesser in WP Admin.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class AGWP_Admin_Settings {
	public const OPTION_KEY = 'agwp_settings';
	public const PAGE_SLUG  = 'anime-guesser-wp-settings';

	public static function init(): void {
		add_action( 'admin_menu', array( __CLASS__, 'register_menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
	}

	/**
	 * Valori di default del plugin.
	 *
	 * @return array<string, mixed>
	 */
	public static function get_defaults(): array {
		return array(
			'socket_server_url' => 'http://localhost:4000',
			'data_source_mode'  => 'hybrid', // hybrid | anilist | local
			'default_mode'      => 'hub',    // hub | single | multi
			'enable_anilist'    => 1,
		);
	}

	/**
	 * Recupera le impostazioni unite ai default.
	 *
	 * @return array<string, mixed>
	 */
	public static function get_settings(): array {
		$saved = get_option( self::OPTION_KEY, array() );
		if ( ! is_array( $saved ) ) {
			$saved = array();
		}
		return wp_parse_args( $saved, self::get_defaults() );
	}

	public static function register_menu(): void {
		add_options_page(
			__( 'Anime Guesser WP', 'anime-guesser-wp' ),
			__( 'Anime Guesser', 'anime-guesser-wp' ),
			'manage_options',
			self::PAGE_SLUG,
			array( __CLASS__, 'render_page' )
		);
	}

	public static function register_settings(): void {
		register_setting(
			self::PAGE_SLUG,
			self::OPTION_KEY,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( __CLASS__, 'sanitize_settings' ),
				'default'           => self::get_defaults(),
			)
		);

		add_settings_section(
			'agwp_main_section',
			__( 'Configurazione Generale e Multiplayer', 'anime-guesser-wp' ),
			static function (): void {
				echo '<p>' . esc_html__( 'Configura il server Socket.io per le stanze multiplayer e la sorgente dati anime. Inserisci lo shortcode [anime_guesser] in qualsiasi pagina.', 'anime-guesser-wp' ) . '</p>';
			},
			self::PAGE_SLUG
		);

		add_settings_field(
			'socket_server_url',
			__( 'URL Server Realtime (Socket.io)', 'anime-guesser-wp' ),
			array( __CLASS__, 'render_socket_url_field' ),
			self::PAGE_SLUG,
			'agwp_main_section'
		);

		add_settings_field(
			'data_source_mode',
			__( 'Sorgente Database Anime', 'anime-guesser-wp' ),
			array( __CLASS__, 'render_data_source_field' ),
			self::PAGE_SLUG,
			'agwp_main_section'
		);

		add_settings_field(
			'default_mode',
			__( 'Modalità iniziale shortcode', 'anime-guesser-wp' ),
			array( __CLASS__, 'render_default_mode_field' ),
			self::PAGE_SLUG,
			'agwp_main_section'
		);
	}

	/**
	 * Sanitizza i campi salvati dall'admin.
	 *
	 * @param mixed $input Raw submitted settings.
	 * @return array<string, mixed>
	 */
	public static function sanitize_settings( $input ): array {
		$defaults = self::get_defaults();
		$raw      = is_array( $input ) ? $input : array();

		$socket_url = isset( $raw['socket_server_url'] )
			? esc_url_raw( trim( (string) $raw['socket_server_url'] ) )
			: $defaults['socket_server_url'];

		$allowed_sources = array( 'hybrid', 'anilist', 'local' );
		$data_source     = isset( $raw['data_source_mode'] ) && in_array( $raw['data_source_mode'], $allowed_sources, true )
			? $raw['data_source_mode']
			: $defaults['data_source_mode'];

		$allowed_modes = array( 'hub', 'single', 'multi' );
		$default_mode  = isset( $raw['default_mode'] ) && in_array( $raw['default_mode'], $allowed_modes, true )
			? $raw['default_mode']
			: $defaults['default_mode'];

		return array(
			'socket_server_url' => untrailingslashit( $socket_url ),
			'data_source_mode'  => $data_source,
			'default_mode'      => $default_mode,
			'enable_anilist'    => 'local' === $data_source ? 0 : 1,
		);
	}

	public static function render_socket_url_field(): void {
		$settings = self::get_settings();
		?>
		<input
			type="url"
			class="regular-text code"
			name="<?php echo esc_attr( self::OPTION_KEY ); ?>[socket_server_url]"
			value="<?php echo esc_attr( (string) $settings['socket_server_url'] ); ?>"
			placeholder="https://anime-ws.tuodominio.it"
		/>
		<p class="description">
			<?php esc_html_e( 'URL del microservizio Node.js + Socket.io (es. http://localhost:4000 in locale o https://... in produzione).', 'anime-guesser-wp' ); ?>
		</p>
		<?php
	}

	public static function render_data_source_field(): void {
		$settings = self::get_settings();
		$current  = (string) $settings['data_source_mode'];
		?>
		<select name="<?php echo esc_attr( self::OPTION_KEY ); ?>[data_source_mode]">
			<option value="hybrid" <?php selected( $current, 'hybrid' ); ?>>
				<?php esc_html_e( 'Ibrido: AniList GraphQL + Fallback JSON locale (Consigliato)', 'anime-guesser-wp' ); ?>
			</option>
			<option value="anilist" <?php selected( $current, 'anilist' ); ?>>
				<?php esc_html_e( 'Solo AniList API (+ sinonimi locali)', 'anime-guesser-wp' ); ?>
			</option>
			<option value="local" <?php selected( $current, 'local' ); ?>>
				<?php esc_html_e( 'Solo JSON locale (Offline / Test)', 'anime-guesser-wp' ); ?>
			</option>
		</select>
		<?php
	}

	public static function render_default_mode_field(): void {
		$settings = self::get_settings();
		$current  = (string) $settings['default_mode'];
		?>
		<select name="<?php echo esc_attr( self::OPTION_KEY ); ?>[default_mode]">
			<option value="hub" <?php selected( $current, 'hub' ); ?>>
				<?php esc_html_e( 'Hub Principale (Scelta Single / Multiplayer)', 'anime-guesser-wp' ); ?>
			</option>
			<option value="single" <?php selected( $current, 'single' ); ?>>
				<?php esc_html_e( 'Single Player', 'anime-guesser-wp' ); ?>
			</option>
			<option value="multi" <?php selected( $current, 'multi' ); ?>>
				<?php esc_html_e( 'Multiplayer Lobby', 'anime-guesser-wp' ); ?>
			</option>
		</select>
		<?php
	}

	public static function render_page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'Anime Guesser WP — Impostazioni', 'anime-guesser-wp' ); ?></h1>
			<form method="post" action="options.php">
				<?php
				settings_fields( self::PAGE_SLUG );
				do_settings_sections( self::PAGE_SLUG );
				submit_button( __( 'Salva Impostazioni', 'anime-guesser-wp' ) );
				?>
			</form>
			<hr />
			<h2><?php esc_html_e( 'Utilizzo Shortcode', 'anime-guesser-wp' ); ?></h2>
			<p><code>[anime_guesser]</code></p>
			<p><code>[anime_guesser mode="single" server_url="https://anime-ws.tuodominio.it"]</code></p>
		</div>
		<?php
	}
}
