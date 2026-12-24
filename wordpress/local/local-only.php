<?php
/**
 * Loaded only by the local copy (wordpress/local/compose.yml), never uploaded.
 * Signs you in as "mehmet" (editor) without a password and keeps everything on
 * this computer: the rebuild request to GitHub is answered here.
 */

defined( 'ABSPATH' ) || exit;

if ( 'local' === wp_get_environment_type() ) {
	define( 'BOSTANCI_GITHUB_REPO', 'local/test' );
	define( 'BOSTANCI_GITHUB_TOKEN', 'local' );

	add_filter(
		'pre_http_request',
		static fn( $response, $args, $url ) => str_contains( $url, 'api.github.com' )
			? array( 'headers' => array(), 'body' => '', 'response' => array( 'code' => 204, 'message' => '' ), 'cookies' => array(), 'filename' => null )
			: $response,
		10,
		3
	);

	add_action(
		'login_init',
		static function () {
			$user = get_user_by( 'login', 'mehmet' );
			if ( $user && 'logout' !== ( $_GET['action'] ?? '' ) ) {
				wp_set_auth_cookie( $user->ID, true );
				wp_safe_redirect( admin_url( 'admin.php?page=bostanci-eserler' ) );
				exit;
			}
		}
	);
}
