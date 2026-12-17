<?php
/**
 * Endpoint REST API WordPress per servire il dataset locale di fallback e stato plugin.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class AGWP_REST_API {
	public const NAMESPACE = 'anime-guesser/v1';

	public static function init(): void {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}

	public static function register_routes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/health',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_health' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/catalog',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_catalog' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	public static function get_health(): WP_REST_Response {
		$settings = AGWP_Admin_Settings::get_settings();
		return new WP_REST_Response(
			array(
				'ok'             => true,
				'version'        => AGWP_VERSION,
				'dataSourceMode' => $settings['data_source_mode'],
			),
			200
		);
	}

	public static function get_catalog(): WP_REST_Response {
		$path = AGWP_PLUGIN_DIR . 'data/anime-fallback.json';
		if ( ! file_exists( $path ) ) {
			return new WP_REST_Response(
				array(
					'error' => 'Fallback dataset not found',
					'items' => array(),
				),
				404
			);
		}

		$raw = file_get_contents( $path );
		if ( false === $raw ) {
			return new WP_REST_Response(
				array(
					'error' => 'Unable to read fallback dataset',
					'items' => array(),
				),
				500
			);
		}

		$decoded = json_decode( $raw, true );
		if ( ! is_array( $decoded ) ) {
			return new WP_REST_Response(
				array(
					'error' => 'Invalid fallback JSON',
					'items' => array(),
				),
				500
			);
		}

		return new WP_REST_Response( $decoded, 200 );
	}
}
