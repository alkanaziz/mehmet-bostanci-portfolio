<?php
/**
 * Site editor ("Siteyi düzenle"): the admin app shows the pages of the site and lets
 * the artist edit them in place. This file provides what WordPress does not have:
 * saving site settings and the menu over REST, protection of the pages the site
 * build needs, and an admin without posts and comments (the site has neither).
 */

defined( 'ABSPATH' ) || exit;

/** The site build fails without these pages: they cannot be deleted, renamed or unpublished. */
const BOSTANCI_FIXED_PAGES = array( 'ueber-mich', 'werke', 'kontakt', 'impressum' );
/** All WordPress pages the site can show; any other page would not appear anywhere. */
const BOSTANCI_SITE_PAGES  = array( 'ueber-mich', 'werke', 'kontakt', 'impressum', 'datenschutz' );

/* ---- Page protection ------------------------------------------------------ */

function bostanci_is_fixed_page( $post ) {
	$post = get_post( $post );
	return $post && 'page' === $post->post_type && 'publish' === $post->post_status && ! $post->post_parent
		&& in_array( $post->post_name, BOSTANCI_FIXED_PAGES, true );
}

add_filter(
	'map_meta_cap',
	static function ( $caps, $cap, $user_id, $args ) {
		return in_array( $cap, array( 'delete_post', 'delete_page' ), true ) && ! empty( $args[0] ) && bostanci_is_fixed_page( $args[0] )
			? array( 'do_not_allow' )
			: $caps;
	},
	10,
	4
);

// Whatever screen is used: address, status and visibility of these pages stay.
add_filter(
	'wp_insert_post_data',
	static function ( $data, $postarr ) {
		$id = (int) ( $postarr['ID'] ?? 0 );
		if ( $id && 'page' === $data['post_type'] && bostanci_is_fixed_page( $id ) ) {
			$data['post_name']     = get_post( $id )->post_name;
			$data['post_status']   = 'publish';
			$data['post_parent']   = 0;
			$data['post_password'] = '';
		}
		return $data;
	},
	20,
	2
);

/* ---- No posts, no comments ------------------------------------------------- */

add_filter(
	'register_post_type_args',
	static function ( $args, $type ) {
		return 'post' === $type
			? array_merge( $args, array( 'public' => false, 'show_ui' => false, 'show_in_menu' => false, 'show_in_admin_bar' => false, 'show_in_nav_menus' => false, 'show_in_rest' => false ) )
			: $args;
	},
	10,
	2
);
add_filter( 'comments_open', '__return_false' );
add_filter( 'pings_open', '__return_false' );
add_action(
	'init',
	static function () {
		foreach ( get_post_types_by_support( 'comments' ) as $type ) {
			remove_post_type_support( $type, 'comments' );
			remove_post_type_support( $type, 'trackbacks' );
		}
	},
	100
);
add_filter(
	'rest_endpoints',
	static fn( $endpoints ) => array_filter( $endpoints, static fn( $route ) => ! str_starts_with( $route, '/wp/v2/comments' ), ARRAY_FILTER_USE_KEY )
);
add_action(
	'admin_menu',
	static function () {
		remove_menu_page( 'edit.php' );
		remove_menu_page( 'edit-comments.php' );
		remove_submenu_page( 'options-general.php', 'options-discussion.php' );
	},
	999
);
add_action( 'admin_bar_menu', static fn( $bar ) => $bar->remove_node( 'comments' ), 999 );
add_action(
	'wp_dashboard_setup',
	static function () {
		foreach ( array( 'dashboard_activity' => 'normal', 'dashboard_right_now' => 'normal', 'dashboard_quick_press' => 'side', 'dashboard_primary' => 'side' ) as $id => $side ) {
			remove_meta_box( $id, 'dashboard', $side );
		}
	}
);
add_action(
	'admin_init',
	static function () {
		global $pagenow;
		$posts = in_array( $pagenow, array( 'edit.php', 'post-new.php' ), true ) && 'post' === ( $_GET['post_type'] ?? 'post' ); // phpcs:ignore WordPress.Security.NonceVerification -- read-only
		if ( $posts || 'edit-comments.php' === $pagenow ) {
			wp_safe_redirect( admin_url( 'admin.php?page=' . BOSTANCI_APP_PAGE ) );
			exit;
		}
	}
);

/* ---- Opens after login, over the full window for the artist ------------------ */

add_filter(
	'login_redirect',
	static function ( $url, $requested, $user ) {
		return $user instanceof WP_User && $user->has_cap( 'edit_pages' ) && in_array( $requested, array( '', admin_url() ), true )
			? admin_url( 'admin.php?page=' . BOSTANCI_APP_PAGE )
			: $url;
	},
	10,
	3
);

add_filter(
	'admin_body_class',
	static function ( $classes ) {
		$screen = get_current_screen();
		return $screen && 'toplevel_page_' . BOSTANCI_APP_PAGE === $screen->id && ! current_user_can( 'manage_options' ) ? $classes . ' bcms-full' : $classes;
	}
);

/* ---- Rich category texts ------------------------------------------------------- */

// WordPress allows hardly any formatting in category descriptions; allow what pages may contain.
remove_filter( 'pre_term_description', 'wp_filter_kses' );
add_filter( 'pre_term_description', 'wp_filter_post_kses' );

/* ---- Endpoints ------------------------------------------------------------------ */

add_action(
	'rest_api_init',
	static function () {
		register_rest_field(
			'page',
			'gorsel',
			array(
				'get_callback' => static fn( $page ) => bostanci_image_data( get_post_thumbnail_id( $page['id'] ) ),
				'schema'       => array( 'type' => array( 'object', 'null' ), 'context' => array( 'view', 'edit' ), 'readonly' => true ),
			)
		);
		register_rest_route(
			'bostanci/v1',
			'/ayarlar',
			array(
				'methods'             => 'POST',
				'permission_callback' => static fn() => current_user_can( 'edit_pages' ),
				'callback'            => 'bostanci_rest_save_settings',
				'args'                => array(
					'home_image' => array( 'type' => 'integer', 'minimum' => 0 ),
					'email'      => array( 'type' => 'string' ),
					'address'    => array( 'type' => 'string' ),
					'social'     => array( 'type' => 'array', 'items' => array( 'type' => 'string' ) ),
				),
			)
		);
		$menu_cap = static fn() => current_user_can( 'edit_theme_options' );
		register_rest_route(
			'bostanci/v1',
			'/menu-duzen',
			array(
				array( 'methods' => 'GET', 'permission_callback' => static fn() => current_user_can( 'edit_pages' ), 'callback' => 'bostanci_rest_menu' ),
				array(
					'methods'             => 'POST',
					'permission_callback' => $menu_cap,
					'callback'            => 'bostanci_rest_save_menu',
					'args'                => array(
						'ogeler' => array(
							'type'     => 'array',
							'required' => true,
							'items'    => array(
								'type'       => 'object',
								'properties' => array(
									'id'     => array( 'type' => 'integer' ),
									'parent' => array( 'type' => 'integer' ), // position of the parent in this list, -1 = top level
									'type'   => array( 'type' => 'string', 'enum' => array( 'page', 'category', 'link' ) ),
									'object' => array( 'type' => 'integer' ),
									'title'  => array( 'type' => 'string' ),
									'url'    => array( 'type' => 'string' ),
								),
							),
						),
					),
				),
			)
		);
	}
);

/** Saves only the fields that were sent. */
function bostanci_rest_save_settings( WP_REST_Request $request ) {
	$settings = bostanci_get_settings();
	foreach ( array( 'home_image', 'email', 'address', 'social' ) as $key ) {
		if ( $request->has_param( $key ) ) {
			$settings[ $key ] = $request[ $key ];
		}
	}
	if ( '' !== $settings['email'] && ! is_email( $settings['email'] ) ) {
		return new WP_Error( 'bostanci_eposta', 'E-posta adresi geçerli değil. Örnek: info@bostanci-art.de', array( 'status' => 400 ) );
	}
	if ( $request->has_param( 'social' ) ) {
		foreach ( array_filter( array_map( 'trim', $settings['social'] ) ) as $url ) {
			if ( ! wp_http_validate_url( $url ) ) {
				return new WP_Error( 'bostanci_sosyal', sprintf( 'Bu bağlantı geçerli değil: %s', $url ), array( 'status' => 400 ) );
			}
		}
	}
	if ( $settings['home_image'] && ! wp_attachment_is_image( $settings['home_image'] ) ) {
		return new WP_Error( 'bostanci_gorsel', 'Bu görsel artık yok. Başka bir görsel seçin.', array( 'status' => 400 ) );
	}
	update_option( BOSTANCI_SETTINGS, bostanci_sanitize_settings( $settings ) );
	return rest_do_request( new WP_REST_Request( 'GET', '/bostanci/v1/ayarlar' ) );
}

/** The menu with everything the editor needs, including categories that are still empty. */
function bostanci_rest_menu() {
	list( , $items ) = bostanci_menu_items();
	$out             = array();
	foreach ( $items as $item ) {
		$type = array( 'taxonomy' => 'category', 'post_type' => 'page' )[ $item->type ] ?? 'link';
		$term = 'category' === $type ? get_term( (int) $item->object_id, 'eser_kategori' ) : null;
		$out[] = array(
			'id'     => (int) $item->ID,
			'parent' => (int) $item->menu_item_parent,
			'type'   => $type,
			'object' => 'link' === $type ? 0 : (int) $item->object_id,
			'title'  => html_entity_decode( $item->title, ENT_QUOTES, 'UTF-8' ),
			'path'   => bostanci_menu_path( $item ),
			'empty'  => $term instanceof WP_Term && 0 === (int) $term->count,
		);
	}
	return $out;
}

function bostanci_rest_save_menu( WP_REST_Request $request ) {
	list( $menu_id, $items ) = bostanci_menu_items();
	if ( ! $menu_id ) {
		return new WP_Error( 'bostanci_menu', 'Site menüsü bulunamadı.', array( 'status' => 409 ) );
	}
	$existing = array();
	foreach ( $items as $item ) {
		$existing[ (int) $item->ID ] = $item;
	}

	// Check everything first: a wrong entry must not leave a half-saved menu.
	$rows = array();
	foreach ( $request['ogeler'] as $i => $row ) {
		$old    = $existing[ (int) ( $row['id'] ?? 0 ) ] ?? null;
		$title  = sanitize_text_field( $row['title'] ?? '' );
		$parent = (int) ( $row['parent'] ?? -1 );
		$args   = array( 'menu-item-title' => wp_slash( $title ), 'menu-item-status' => 'publish', 'menu-item-position' => $i + 1 );
		if ( $parent >= $i ) {
			return new WP_Error( 'bostanci_menu', 'Menü sırası geçerli değil. Sayfayı yenileyin.', array( 'status' => 400 ) );
		}
		if ( 'category' === $row['type'] ) {
			if ( ! get_term( (int) $row['object'], 'eser_kategori' ) instanceof WP_Term ) {
				return new WP_Error( 'bostanci_menu', 'Menüdeki bir kategori artık yok. Sayfayı yenileyin.', array( 'status' => 409 ) );
			}
			$args += array( 'menu-item-type' => 'taxonomy', 'menu-item-object' => 'eser_kategori', 'menu-item-object-id' => (int) $row['object'] );
		} elseif ( 'page' === $row['type'] ) {
			$page = get_post( (int) $row['object'] );
			if ( ! $page || 'page' !== $page->post_type || 'publish' !== $page->post_status || ( ! $old && ! in_array( $page->post_name, BOSTANCI_SITE_PAGES, true ) ) ) {
				return new WP_Error( 'bostanci_menu', 'Bu sayfa sitede yok, menüye eklenemez.', array( 'status' => 400 ) );
			}
			$args += array( 'menu-item-type' => 'post_type', 'menu-item-object' => 'page', 'menu-item-object-id' => $page->ID );
		} else {
			$url = trim( (string) ( $row['url'] ?? '' ) );
			if ( ! preg_match( '~^/(?!/)~', $url ) && ! wp_http_validate_url( $url ) ) {
				return new WP_Error( 'bostanci_menu', sprintf( '“%s” için geçerli bir bağlantı yazın. Örnek: https://www.beispiel.de', $title ), array( 'status' => 400 ) );
			}
			$args += array( 'menu-item-type' => 'custom', 'menu-item-url' => esc_url_raw( $url ) );
		}
		if ( '' === $title && 'category' !== $row['type'] ) {
			return new WP_Error( 'bostanci_menu', 'Her menü öğesinin bir adı olmalı.', array( 'status' => 400 ) );
		}
		$rows[ $i ] = array( $old ? (int) $old->ID : 0, $parent, $args );
	}

	$ids = array();
	foreach ( $rows as $i => list( $id, $parent, $args ) ) {
		$args['menu-item-parent-id'] = $parent >= 0 ? $ids[ $parent ] : 0;
		$saved                       = wp_update_nav_menu_item( $menu_id, $id, $args );
		if ( is_wp_error( $saved ) ) {
			return $saved;
		}
		$ids[ $i ] = $saved;
	}
	foreach ( array_diff( array_keys( $existing ), $ids ) as $removed ) {
		wp_delete_post( $removed, true ); // only the menu entry, not the page behind it
	}
	bostanci_request_rebuild();
	return bostanci_rest_menu();
}
