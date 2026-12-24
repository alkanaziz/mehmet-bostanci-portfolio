<?php
// Runs once inside the local container: installs WordPress in Turkish, activates
// the plugin and prints a one-time password for the content import.
define( 'WP_INSTALLING', true );
$_SERVER['HTTP_HOST'] = 'localhost:8091';
require '/var/www/html/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/upgrade.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';
require_once ABSPATH . 'wp-admin/includes/translation-install.php';

if ( ! is_blog_installed() ) {
	wp_install( 'Bostanci CMS (yerel kopya)', 'yonetici', 'yonetici@example.test', false, '', wp_generate_password( 24 ) );
}
update_option( 'siteurl', 'http://localhost:8091' );
update_option( 'home', 'http://localhost:8091' );
update_option( 'permalink_structure', '/%postname%/' );
update_option( 'timezone_string', 'Europe/Berlin' );
if ( wp_download_language_pack( 'tr_TR' ) ) {
	update_option( 'WPLANG', 'tr_TR' );
}
wp_set_current_user( 1 );
update_option( 'bostanci_slugs_v2', 'done' );
$result = activate_plugin( 'bostanci-cms/bostanci-cms.php' );
if ( is_wp_error( $result ) ) {
	fwrite( STDERR, $result->get_error_message() . "\n" );
	exit( 1 );
}
if ( ! username_exists( 'mehmet' ) ) {
	$id = wp_create_user( 'mehmet', wp_generate_password( 24 ), 'mehmet@example.test' );
	( new WP_User( $id ) )->set_role( 'editor' );
}
list( $password ) = WP_Application_Passwords::create_new_application_password( 1, array( 'name' => 'import-' . time() ) );
echo $password;
