<?php
/**
 * Artwork manager ("Eserler"): categories first, then one wall per category with
 * upload, ordering and groups. The screen itself is a small React app
 * (source: wordpress/admin-app, built into assets/eserler.js); this file provides
 * the admin page, the category fields and the few endpoints WordPress does not have.
 *
 * Data model is unchanged: artwork = post "eser", order = menu_order, artworks with
 * the same "grup_kodu" in a category form one row on the site.
 */

defined( 'ABSPATH' ) || exit;

const BOSTANCI_APP_PAGE           = 'bostanci-eserler';
const BOSTANCI_PENDING            = 'bostanci_rebuild_pending';
const BOSTANCI_REBUILD_DELAY      = 60; // seconds without a change before the site is rebuilt
const BOSTANCI_FIXED_CATEGORIES   = array( 'workshop' ); // has its own page on the site, cannot be deleted
const BOSTANCI_ARTWORK_STATUSES   = array( 'publish', 'draft', 'pending', 'private', 'future' );

/* ---- Admin page ------------------------------------------------------- */

// Priority 9: before WordPress adds the classic list as a submenu.
add_action(
	'admin_menu',
	static function () {
		add_menu_page( 'Siteyi düzenle', 'Siteyi düzenle', 'edit_others_posts', BOSTANCI_APP_PAGE, 'bostanci_app_page', 'dashicons-welcome-widgets-menus', 2 );
		add_submenu_page( BOSTANCI_APP_PAGE, 'Siteyi düzenle', 'Siteyi düzenle', 'edit_others_posts', BOSTANCI_APP_PAGE, 'bostanci_app_page' );
	},
	9
);

function bostanci_app_page() {
	echo '<div id="bostanci-eserler" class="bcms"><noscript>Bu sayfa için JavaScript gerekli.</noscript></div>';
}

add_action(
	'admin_enqueue_scripts',
	static function ( $hook ) {
		if ( 'toplevel_page_' . BOSTANCI_APP_PAGE !== $hook ) {
			return;
		}
		$dir = plugin_dir_path( __DIR__ );
		$url = plugin_dir_url( __DIR__ );
		wp_enqueue_editor(); // TinyMCE, for editing texts in place
		wp_enqueue_style( 'bostanci-eserler', $url . 'assets/eserler.css', array(), (string) filemtime( $dir . 'assets/eserler.css' ) );
		wp_enqueue_script( 'bostanci-eserler', $url . 'assets/eserler.js', array( 'wp-element', 'wp-api-fetch' ), (string) filemtime( $dir . 'assets/eserler.js' ), true );
		wp_add_inline_script(
			'bostanci-eserler',
			'window.BostanciEserler = ' . wp_json_encode(
				array(
					'restUrl'      => esc_url_raw( rest_url() ),
					'nonce'        => wp_create_nonce( 'wp_rest' ),
					'site'         => BOSTANCI_PUBLIC_SITE,
					'admin'        => current_user_can( 'manage_options' ),
					'panelUrl'     => admin_url( 'index.php' ),
					'logoutUrl'    => html_entity_decode( wp_logout_url() ),
					'trashUrl'     => admin_url( 'edit.php?post_status=trash&post_type=eser' ),
					'maxUpload'    => (int) wp_max_upload_size(),
					'rebuildDelay' => BOSTANCI_REBUILD_DELAY,
				)
			) . ';',
			'before'
		);
	}
);

/* ---- Categories: cover, order, slug, protection ------------------------- */

add_action(
	'init',
	static function () {
		foreach ( array( 'kapak', 'sira' ) as $key ) {
			register_term_meta(
				'eser_kategori',
				$key,
				array(
					'type'              => 'integer',
					'single'            => true,
					'default'           => 0,
					'sanitize_callback' => 'absint',
					'show_in_rest'      => true,
					'auth_callback'     => static fn() => current_user_can( 'manage_categories' ),
				)
			);
		}
	},
	11
);

/** IDs of a category's artworks in site order (without the trash). */
function bostanci_category_artworks( $term_id, $args = array() ) {
	return get_posts(
		array_merge(
			array(
				'post_type'      => 'eser',
				'post_status'    => BOSTANCI_ARTWORK_STATUSES,
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'orderby'        => array( 'menu_order' => 'ASC', 'date' => 'DESC' ),
				'tax_query'      => array( array( 'taxonomy' => 'eser_kategori', 'terms' => (int) $term_id ) ), // phpcs:ignore WordPress.DB.SlowDBQuery
			),
			$args
		)
	);
}

add_action(
	'rest_api_init',
	static function () {
		$field = static fn( $callback, $type ) => array(
			'get_callback' => $callback,
			'schema'       => array( 'type' => $type, 'context' => array( 'view', 'edit' ), 'readonly' => true ),
		);
		// 0 = never ordered by hand; the site then sorts by name.
		register_rest_field( 'eser_kategori', 'sira', $field( static fn( $t ) => (int) get_term_meta( $t['id'], 'sira', true ), 'integer' ) );
		register_rest_field( 'eser_kategori', 'taslak_sayisi', $field( static fn( $t ) => count( bostanci_category_artworks( $t['id'], array( 'post_status' => 'draft' ) ) ), 'integer' ) );
		register_rest_field( 'eser_kategori', 'silinebilir', $field( static fn( $t ) => ! in_array( $t['slug'], BOSTANCI_FIXED_CATEGORIES, true ), 'boolean' ) );
		register_rest_field(
			'eser_kategori',
			'kapak_gorsel',
			$field(
				static function ( $t ) {
					$image = bostanci_image_data( get_term_meta( $t['id'], 'kapak', true ) );
					if ( $image ) {
						return $image;
					}
					// No cover chosen: the first artwork on the site, or a draft in a new category.
					foreach ( array( 'publish', 'draft' ) as $status ) {
						$first = bostanci_category_artworks( $t['id'], array( 'posts_per_page' => 1, 'post_status' => $status, 'meta_key' => '_thumbnail_id' ) ); // phpcs:ignore WordPress.DB.SlowDBQuery
						if ( $first ) {
							return bostanci_image_data( get_post_thumbnail_id( $first[0] ) );
						}
					}
					return null;
				},
				array( 'object', 'null' )
			)
		);
	}
);

// New categories: German transliteration in the address (Gemälde -> gemaelde).
add_filter(
	'wp_insert_term_data',
	static function ( $data, $taxonomy, $args ) {
		if ( 'eser_kategori' === $taxonomy && empty( $args['slug'] ) ) {
			$data['slug'] = wp_unique_term_slug(
				sanitize_title( remove_accents( wp_unslash( $data['name'] ), 'de_DE' ) ),
				(object) array( 'taxonomy' => $taxonomy, 'parent' => 0 )
			);
		}
		return $data;
	},
	10,
	3
);

// New categories go last and get an entry below "Werke" in the site menu.
add_action(
	'created_eser_kategori',
	static function ( $term_id ) {
		$orders = array();
		foreach ( get_terms( array( 'taxonomy' => 'eser_kategori', 'hide_empty' => false, 'fields' => 'ids', 'exclude' => array( $term_id ) ) ) as $id ) {
			$orders[] = (int) get_term_meta( $id, 'sira', true );
		}
		if ( $orders && max( $orders ) > 0 ) {
			update_term_meta( $term_id, 'sira', max( $orders ) + 1 );
		}
		bostanci_menu_add_category( $term_id );
	}
);

// A category with artworks (they would vanish from the site) or a fixed one
// (the site build needs it) cannot be deleted, on any screen.
add_filter(
	'map_meta_cap',
	static function ( $caps, $cap, $user_id, $args ) {
		if ( 'delete_term' !== $cap || empty( $args[0] ) ) {
			return $caps;
		}
		$term = get_term( (int) $args[0] );
		if ( $term instanceof WP_Term && 'eser_kategori' === $term->taxonomy
			&& ( in_array( $term->slug, BOSTANCI_FIXED_CATEGORIES, true ) || bostanci_category_artworks( $term->term_id, array( 'posts_per_page' => 1 ) ) ) ) {
			return array( 'do_not_allow' );
		}
		return $caps;
	},
	10,
	4
);

/* ---- Site menu: categories below "Werke" -------------------------------- */

function bostanci_menu_items() {
	$locations = get_nav_menu_locations();
	$menu_id   = (int) ( $locations['ana-menu'] ?? 0 );
	$items     = $menu_id ? wp_get_nav_menu_items( $menu_id ) : array();
	return array( $menu_id, $items ? $items : array() );
}

function bostanci_menu_add_category( $term_id ) {
	list( $menu_id, $items ) = bostanci_menu_items();
	$parent                  = 0;
	foreach ( $items as $item ) {
		if ( 'taxonomy' === $item->type && (int) $item->object_id === (int) $term_id ) {
			return;
		}
		if ( '/werke/' === trailingslashit( bostanci_menu_path( $item ) ) ) {
			$parent = (int) $item->ID;
		}
	}
	if ( $parent ) {
		wp_update_nav_menu_item(
			$menu_id,
			0,
			array(
				'menu-item-type'      => 'taxonomy',
				'menu-item-object'    => 'eser_kategori',
				'menu-item-object-id' => (int) $term_id,
				'menu-item-parent-id' => $parent,
				'menu-item-position'  => count( $items ) + 1,
				'menu-item-status'    => 'publish',
			)
		);
	}
}

/** Puts the category entries of the menu into the given order; other entries stay in place. */
function bostanci_menu_sort_categories( $term_ids ) {
	global $wpdb;
	list( , $items ) = bostanci_menu_items();
	$entries         = array_values( array_filter( $items, static fn( $i ) => 'taxonomy' === $i->type && 'eser_kategori' === $i->object && $i->menu_item_parent ) );
	$slots           = array_map( static fn( $i ) => (int) $i->menu_order, $entries );
	sort( $slots );
	$rank = array_flip( array_map( 'intval', $term_ids ) );
	usort( $entries, static fn( $a, $b ) => ( $rank[ (int) $a->object_id ] ?? 999 ) <=> ( $rank[ (int) $b->object_id ] ?? 999 ) );
	foreach ( $entries as $i => $entry ) {
		$wpdb->update( $wpdb->posts, array( 'menu_order' => $slots[ $i ] ), array( 'ID' => $entry->ID ), array( '%d' ), array( '%d' ) );
		clean_post_cache( $entry->ID );
	}
}

/* ---- Endpoints ---------------------------------------------------------- */

add_action(
	'rest_api_init',
	static function () {
		$ids   = array(
			'type'     => 'array',
			'items'    => array( 'type' => 'integer', 'minimum' => 1 ),
			'minItems' => 1,
			'required' => true,
		);
		$id    = array( 'type' => 'integer', 'minimum' => 1, 'required' => true );
		$route = static function ( $path, $method, $cap, $callback, $args = array() ) {
			register_rest_route(
				'bostanci/v1',
				$path,
				array(
					'methods'             => $method,
					'permission_callback' => static fn() => current_user_can( $cap ),
					'callback'            => $callback,
					'args'                => $args,
				)
			);
		};

		$route( '/duzen', 'POST', 'edit_others_posts', 'bostanci_rest_layout', array(
			'kategori' => $id,
			'gruplar'  => array( 'type' => 'array', 'required' => true, 'items' => array( 'type' => 'array', 'items' => array( 'type' => 'integer', 'minimum' => 1 ) ) ),
		) );
		$route( '/tasi', 'POST', 'edit_others_posts', 'bostanci_rest_move', array( 'eserler' => $ids, 'kategori' => $id ) );
		$route( '/cop', 'POST', 'delete_others_posts', 'bostanci_rest_trash', array( 'eserler' => $ids ) );
		$route( '/geri-al', 'POST', 'delete_others_posts', 'bostanci_rest_untrash', array( 'eserler' => $ids ) );
		$route( '/kategori-sirasi', 'POST', 'manage_categories', 'bostanci_rest_category_order', array( 'kategoriler' => $ids ) );
		$route( '/kategori-sil', 'POST', 'manage_categories', 'bostanci_rest_category_delete', array( 'kategori' => $id, 'hedef' => array( 'type' => 'integer', 'default' => 0 ) ) );
		$route( '/yayin', 'GET', 'edit_others_posts', 'bostanci_rest_rebuild_status' );
		$route( '/yayin', 'POST', 'edit_others_posts', static function () {
			bostanci_trigger_rebuild();
			return bostanci_rest_rebuild_status();
		} );
	}
);

function bostanci_rest_term( $term_id ) {
	$term = get_term( (int) $term_id, 'eser_kategori' );
	return $term instanceof WP_Term ? $term : new WP_Error( 'bostanci_kategori', 'Bu kategori artık yok. Sayfayı yenileyin.', array( 'status' => 404 ) );
}

/** Every id must be an artwork that is not in the trash. */
function bostanci_check_artworks( $ids, $statuses = BOSTANCI_ARTWORK_STATUSES ) {
	foreach ( $ids as $id ) {
		if ( 'eser' !== get_post_type( $id ) || ! in_array( get_post_status( $id ), $statuses, true ) ) {
			return new WP_Error( 'bostanci_eser', 'Bazı eserler bu arada değişmiş. Sayfayı yenileyin.', array( 'status' => 409 ) );
		}
	}
	return true;
}

function bostanci_group_code( $id ) {
	return (string) get_post_meta( $id, 'grup_kodu', true );
}

/**
 * Saves the wall of one category: order and groups, as [[id, id], [id], ...].
 * Existing group codes are kept where possible; the user never sees them.
 */
function bostanci_rest_layout( WP_REST_Request $request ) {
	global $wpdb;
	$term = bostanci_rest_term( $request['kategori'] );
	if ( is_wp_error( $term ) ) {
		return $term;
	}
	$rows = array_values( array_filter( $request['gruplar'] ) );
	$ids  = $rows ? array_merge( ...$rows ) : array();
	$all  = array_map( 'intval', bostanci_category_artworks( $term->term_id ) );
	if ( count( $ids ) !== count( array_unique( $ids ) ) || array_diff( $ids, $all ) ) {
		return new WP_Error( 'bostanci_duzen', 'Bu kategori bu arada değişmiş. Sayfayı yenileyin.', array( 'status' => 409 ) );
	}
	// Artworks the client does not know yet (added elsewhere) stay visible, in front.
	foreach ( array_reverse( array_diff( $all, $ids ) ) as $unknown ) {
		array_unshift( $rows, array( $unknown ) );
	}

	// Real groups choose their code first, so a single can never share one with them.
	$codes = array();
	$used  = array();
	foreach ( array( true, false ) as $groups_pass ) {
		foreach ( $rows as $i => $row ) {
			if ( ( count( $row ) > 1 ) !== $groups_pass ) {
				continue;
			}
			$code = '';
			foreach ( $row as $id ) {
				$candidate = bostanci_group_code( $id );
				if ( '' !== $candidate && ! isset( $used[ $candidate ] ) ) {
					$code = $candidate;
					break;
				}
			}
			if ( '' === $code && $groups_pass ) {
				$code = 'GRUP-' . $row[0];
				while ( isset( $used[ $code ] ) ) {
					$code .= 'X';
				}
			}
			if ( '' !== $code ) {
				$used[ $code ] = true;
			}
			$codes[ $i ] = $code;
		}
	}

	$position = 0;
	foreach ( $rows as $i => $row ) {
		foreach ( $row as $id ) {
			++$position;
			if ( (int) get_post_field( 'menu_order', $id ) !== $position ) {
				// Direct update: wp_update_post() would run every save hook per artwork.
				$wpdb->update( $wpdb->posts, array( 'menu_order' => $position ), array( 'ID' => $id ), array( '%d' ), array( '%d' ) );
				clean_post_cache( $id );
			}
			if ( bostanci_group_code( $id ) !== $codes[ $i ] ) {
				update_post_meta( $id, 'grup_kodu', $codes[ $i ] );
			}
		}
	}
	bostanci_request_rebuild();
	return array( 'ok' => true );
}

/** Moves artworks to the front of another category; complete groups stay together. */
function bostanci_move_artworks( $ids, $term_id ) {
	global $wpdb;
	$by_code = array();
	foreach ( $ids as $id ) {
		$code = bostanci_group_code( $id );
		$from = wp_get_object_terms( $id, 'eser_kategori', array( 'fields' => 'ids' ) );
		$by_code[ '' === $code ? 'tek-' . $id : ( $from[0] ?? 0 ) . '|' . $code ][] = $id;
	}
	$position = count( $ids );
	$first    = bostanci_category_artworks( $term_id, array( 'posts_per_page' => 1 ) );
	$start    = $first ? (int) get_post_field( 'menu_order', $first[0] ) : 1;
	foreach ( $by_code as $members ) {
		$code = count( $members ) > 1 ? 'GRUP-' . $members[0] : '';
		foreach ( $members as $id ) {
			wp_set_object_terms( $id, array( (int) $term_id ), 'eser_kategori' );
			update_post_meta( $id, 'grup_kodu', $code );
			$wpdb->update( $wpdb->posts, array( 'menu_order' => $start - $position-- ), array( 'ID' => $id ), array( '%d' ), array( '%d' ) );
			clean_post_cache( $id );
		}
	}
	bostanci_request_rebuild();
}

function bostanci_rest_move( WP_REST_Request $request ) {
	$term  = bostanci_rest_term( $request['kategori'] );
	$check = is_wp_error( $term ) ? $term : bostanci_check_artworks( $request['eserler'] );
	if ( is_wp_error( $check ) ) {
		return $check;
	}
	bostanci_move_artworks( array_values( array_unique( $request['eserler'] ) ), $term->term_id );
	return array( 'ok' => true );
}

function bostanci_rest_trash( WP_REST_Request $request ) {
	$check = bostanci_check_artworks( $request['eserler'] );
	if ( is_wp_error( $check ) ) {
		return $check;
	}
	foreach ( $request['eserler'] as $id ) {
		wp_trash_post( $id );
	}
	return array( 'ok' => true );
}

function bostanci_rest_untrash( WP_REST_Request $request ) {
	$check = bostanci_check_artworks( $request['eserler'], array( 'trash' ) );
	if ( is_wp_error( $check ) ) {
		return $check;
	}
	// Back to the status it had (WordPress' default would be "draft").
	add_filter( 'wp_untrash_post_status', 'wp_untrash_post_set_previous_status', 10, 3 );
	foreach ( $request['eserler'] as $id ) {
		wp_untrash_post( $id );
	}
	return array( 'ok' => true );
}

function bostanci_rest_category_order( WP_REST_Request $request ) {
	foreach ( $request['kategoriler'] as $i => $id ) {
		$term = bostanci_rest_term( $id );
		if ( is_wp_error( $term ) ) {
			return $term;
		}
		update_term_meta( $id, 'sira', $i + 1 );
	}
	bostanci_menu_sort_categories( $request['kategoriler'] );
	bostanci_request_rebuild();
	return array( 'ok' => true );
}

function bostanci_rest_category_delete( WP_REST_Request $request ) {
	$term = bostanci_rest_term( $request['kategori'] );
	if ( is_wp_error( $term ) ) {
		return $term;
	}
	if ( in_array( $term->slug, BOSTANCI_FIXED_CATEGORIES, true ) ) {
		return new WP_Error( 'bostanci_sabit', 'Bu kategorinin sitede kendi sayfası var, bu yüzden silinemez.', array( 'status' => 400 ) );
	}
	$ids = bostanci_category_artworks( $term->term_id );
	if ( $ids ) {
		$target = (int) $request['hedef'] === $term->term_id ? null : bostanci_rest_term( $request['hedef'] );
		if ( ! $target instanceof WP_Term ) {
			return new WP_Error( 'bostanci_hedef', 'Eserlerin taşınacağı kategoriyi seçin.', array( 'status' => 400 ) );
		}
		bostanci_move_artworks( $ids, $target->term_id );
	}
	$deleted = wp_delete_term( $term->term_id, 'eser_kategori' );
	return true === $deleted ? array( 'ok' => true ) : new WP_Error( 'bostanci_sil', 'Kategori silinemedi. Tekrar deneyin.', array( 'status' => 500 ) );
}

/* ---- Delayed rebuild ------------------------------------------------------
 * Changes made in the artwork manager are collected: the app starts one rebuild
 * a minute after the last change (or when it is closed); WP-Cron is the safety
 * net if the browser disappears. All other screens still rebuild at once.
 */

function bostanci_is_app_request() {
	return ! empty( $_SERVER['HTTP_X_BOSTANCI_APP'] );
}

function bostanci_mark_pending() {
	update_option( BOSTANCI_PENDING, time(), false );
	wp_clear_scheduled_hook( 'bostanci_rebuild_due' );
	wp_schedule_single_event( time() + 3 * BOSTANCI_REBUILD_DELAY, 'bostanci_rebuild_due' );
}

function bostanci_clear_pending() {
	delete_option( BOSTANCI_PENDING );
	wp_clear_scheduled_hook( 'bostanci_rebuild_due' );
}

add_action(
	'bostanci_rebuild_due',
	static function () {
		if ( get_option( BOSTANCI_PENDING ) ) {
			bostanci_trigger_rebuild();
		}
	}
);

function bostanci_rest_rebuild_status() {
	$last = get_option( BOSTANCI_STATUS );
	return array(
		'bekliyor' => (bool) get_option( BOSTANCI_PENDING ),
		'son'      => is_array( $last ) ? array( 'zaman' => (int) $last['time'], 'ok' => (bool) $last['ok'], 'mesaj' => (string) $last['message'] ) : null,
	);
}
