<?php
/**
 * Retry queue and failure log.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Holds events whose first delivery attempt failed, plus a short log of the
 * ones that were given up on.
 *
 * Both live in non-autoloaded options rather than a custom table: revenue
 * events arrive at order-completion volume, and the Options API costs no
 * schema, no migration, and no uninstall SQL (constitution §8, ADR-ACH001).
 * Both are bounded — a store that can grow without limit is a worse failure
 * than a dropped event.
 *
 * The log deliberately records references, never payloads: no site id, no
 * revenue figure, nothing that could carry customer data (§11, §14).
 *
 * Every change is a whole-option read-modify-write, so two requests changing a
 * store at once would each write back their own snapshot and the last writer
 * would erase the other's change: a queued event lost with its order left
 * pending, or a settled one resurrected (VOR-278). Each mutation therefore
 * holds a MySQL advisory lock and re-reads the option fresh under it.
 */
final class Voris_Queue {

	/**
	 * Queued events awaiting another attempt.
	 *
	 * @var string
	 */
	const QUEUE_OPTION = 'voris_event_queue';

	/**
	 * Permanently failed deliveries, for the owner to inspect (AC10).
	 *
	 * @var string
	 */
	const LOG_OPTION = 'voris_failure_log';

	/**
	 * Most events held at once. Overflow drops the oldest.
	 *
	 * @var int
	 */
	const MAX_ENTRIES = 200;

	/**
	 * Most failures remembered at once.
	 *
	 * @var int
	 */
	const MAX_LOG_ENTRIES = 50;

	/**
	 * Seconds a mutation waits for another request's mutation to finish.
	 *
	 * A holder keeps the lock only for one option read and write, so this is
	 * reached only when the database is in trouble.
	 *
	 * @var int
	 */
	const LOCK_WAIT = 5;

	/**
	 * Every queued entry, oldest first.
	 *
	 * @return array
	 */
	public static function all(): array {
		return self::read_entries();
	}

	/**
	 * Queue an event for another attempt.
	 *
	 * When the queue is already full the oldest entry is dropped to the
	 * failure log: the freshest revenue signal is the one worth keeping, and
	 * the log preserves the audit trail.
	 *
	 * @param array $event           The full event payload, id included.
	 * @param int   $attempts        Attempts made so far.
	 * @param int   $next_attempt_at Unix timestamp of the next attempt.
	 * @return void
	 */
	public static function enqueue( array $event, int $attempts, int $next_attempt_at ): void {
		if ( ! self::lock() ) {
			/*
			 * Writing without the lock could erase another request's change,
			 * losing its event in silence. Give this one up visibly instead:
			 * logged, and announced so the order's pending marker settles
			 * rather than staying pending forever (VOR-278, ADR-MG001). The
			 * log entry is written without waiting a second time for a lock
			 * that was just unavailable.
			 */
			self::append_log( $event, 'queue_busy', 0 );

			/** This action is documented in includes/class-voris-dispatcher.php. */
			do_action( 'voris_event_failed', $event, 'queue_busy', 0 );

			return;
		}

		$evicted = array();

		try {
			/*
			 * One entry per event id. A retry replaces its predecessor rather than
			 * queueing alongside it, so `attempts` stays authoritative and the
			 * 3-attempt bound cannot be reopened by a duplicate.
			 */
			$event_id = isset( $event['event_id'] ) ? (string) $event['event_id'] : '';
			$entries  = array_values(
				array_filter(
					self::read_entries( true ),
					static function ( $entry ) use ( $event_id ) {
						return (string) $entry['event']['event_id'] !== $event_id;
					}
				)
			);

			$excess = ( count( $entries ) + 1 ) - self::MAX_ENTRIES;

			for ( $i = 0; $i < $excess; $i++ ) {
				$evicted[] = array_shift( $entries )['event'];
			}

			$entries[] = array(
				'event'           => $event,
				'attempts'        => $attempts,
				'next_attempt_at' => $next_attempt_at,
			);

			self::write( self::QUEUE_OPTION, $entries );
		} finally {
			self::unlock();
		}

		// Logged and announced after the queue lock is released: the log takes
		// the same lock, and a listener must not run while it is held.
		foreach ( $evicted as $dropped ) {
			self::log_failure( $dropped, 'queue_overflow', 0 );

			/*
			 * Eviction is a permanent failure like any other, and listeners
			 * depend on hearing about those: without this the WooCommerce
			 * integration never clears the order's pending marker, leaving it
			 * unreportable for good and every later refund skipped
			 * (ADR-MG001).
			 */
			do_action( 'voris_event_failed', $dropped, 'queue_overflow', 0 );
		}
	}

	/**
	 * Entries whose next attempt has come due.
	 *
	 * @param int $now Unix timestamp to compare against.
	 * @return array
	 */
	public static function due_entries( int $now ): array {
		$due = array_filter(
			self::all(),
			static function ( $entry ) use ( $now ) {
				return $entry['next_attempt_at'] <= $now;
			}
		);

		return array_values( $due );
	}

	/**
	 * Drop a queued event by its id.
	 *
	 * @param string $event_id ULID of the event to remove.
	 * @return void
	 */
	public static function remove( string $event_id ): void {
		/*
		 * Without the lock, leave the entry queued: a remove from a stale
		 * snapshot could resurrect another request's settled event, while a
		 * leftover entry is only sent again under its own event id, which
		 * Voris deduplicates.
		 */
		if ( ! self::lock() ) {
			return;
		}

		try {
			$entries   = self::read_entries( true );
			$remaining = array_values(
				array_filter(
					$entries,
					static function ( $entry ) use ( $event_id ) {
						return (string) $entry['event']['event_id'] !== $event_id;
					}
				)
			);

			/*
			 * Most events are delivered on the first attempt and were never
			 * queued, so removing them should not create the option.
			 */
			if ( count( $remaining ) === count( $entries ) ) {
				return;
			}

			self::write( self::QUEUE_OPTION, $remaining );
		} finally {
			self::unlock();
		}
	}

	/**
	 * Record a delivery the plugin has stopped trying to make.
	 *
	 * @param array  $event  The event that failed.
	 * @param string $reason Why it was given up on.
	 * @param int    $code   HTTP status, or 0 when there was none.
	 * @return void
	 */
	public static function log_failure( array $event, string $reason, int $code ): void {
		/*
		 * The log is a diagnostic record, not delivery state: if the lock
		 * cannot be had, writing the entry anyway beats losing it.
		 */
		$locked = self::lock();

		try {
			self::append_log( $event, $reason, $code );
		} finally {
			if ( $locked ) {
				self::unlock();
			}
		}
	}

	/**
	 * Append one entry to a fresh read of the log.
	 *
	 * @param array  $event  The event that failed.
	 * @param string $reason Why it was given up on.
	 * @param int    $code   HTTP status, or 0 when there was none.
	 * @return void
	 */
	private static function append_log( array $event, string $reason, int $code ): void {
		$log = self::fresh( self::LOG_OPTION );

		$log[] = array(
			'time'       => time(),
			'event_name' => isset( $event['event_name'] ) ? (string) $event['event_name'] : '',
			'event_id'   => isset( $event['event_id'] ) ? (string) $event['event_id'] : '',
			'order_ref'  => isset( $event['properties']['order_id'] ) ? (string) $event['properties']['order_id'] : '',
			'reason'     => $reason,
			'code'       => $code,
		);

		self::write( self::LOG_OPTION, array_slice( $log, -self::MAX_LOG_ENTRIES ) );
	}

	/**
	 * The failure log, oldest first.
	 *
	 * @return array
	 */
	public static function log(): array {
		return self::read( self::LOG_OPTION );
	}

	/**
	 * Read a store, tolerating a corrupted option.
	 *
	 * @param string $option Option name.
	 * @return array
	 */
	private static function read( string $option ): array {
		$stored = get_option( $option, array() );

		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * Queued entries, with anything malformed discarded.
	 *
	 * A partial restore, a foreign write, or a future schema change can leave
	 * an entry the drain cannot read. Indexing into it would warn, treat the
	 * entry as permanently due, and — at the queue bound — hand `null` to
	 * `log_failure()` and fatal inside cron, taking every later job with it.
	 *
	 * @param bool $fresh Bypass the object cache: for a read-modify-write under the lock.
	 * @return array
	 */
	private static function read_entries( bool $fresh = false ): array {
		$usable = array_filter(
			$fresh ? self::fresh( self::QUEUE_OPTION ) : self::read( self::QUEUE_OPTION ),
			static function ( $entry ) {
				return is_array( $entry )
					&& isset( $entry['event'], $entry['next_attempt_at'], $entry['attempts'] )
					&& is_array( $entry['event'] )
					&& isset( $entry['event']['event_id'] )
					&& is_numeric( $entry['next_attempt_at'] )
					// The drain increments this; a missing or negative value
					// would reset the attempt count or index the backoff
					// schedule out of range.
					&& is_int( $entry['attempts'] )
					&& $entry['attempts'] >= 1;
			}
		);

		return array_values( $usable );
	}

	/**
	 * Read a store from the database, not from this request's object cache.
	 *
	 * The cache holds whatever this request saw earlier — including "no such
	 * option" — and another request may have changed the row since. A
	 * read-modify-write from that snapshot is exactly the lost update the lock
	 * exists to prevent.
	 *
	 * @param string $option Option name.
	 * @return array
	 */
	private static function fresh( string $option ): array {
		wp_cache_delete( $option, 'options' );

		$notoptions = wp_cache_get( 'notoptions', 'options' );

		if ( is_array( $notoptions ) && isset( $notoptions[ $option ] ) ) {
			unset( $notoptions[ $option ] );
			wp_cache_set( 'notoptions', $notoptions, 'options' );
		}

		return self::read( $option );
	}

	/**
	 * Take the queue lock, waiting briefly for another request's mutation.
	 *
	 * A MySQL advisory lock (`GET_LOCK`) is atomic across DB sessions and is
	 * released when the request's connection closes, so a fatal cannot strand
	 * it. The same primitive guards order claims and the OAuth refresh.
	 *
	 * @return bool Whether this request now holds the lock.
	 */
	private static function lock(): bool {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- An advisory lock, not a cacheable table read; atomicity is the point.
		$got = $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, %d)', self::lock_name( 'queue' ), self::LOCK_WAIT ) );

		return '1' === (string) $got;
	}

	/**
	 * Release the queue lock.
	 *
	 * @return void
	 */
	private static function unlock(): void {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Releasing the advisory lock acquired above.
		$wpdb->get_var( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', self::lock_name( 'queue' ) ) );
	}

	/**
	 * An advisory-lock name, scoped to this install.
	 *
	 * `GET_LOCK` names are global to the MySQL server, so two installs sharing
	 * one server — or two sites of one network — must not serialise on, or
	 * release, each other's lock (VOR-300). Scoped by DB name and table prefix,
	 * hashed to stay well inside MySQL's 64-character limit.
	 *
	 * @param string $purpose `queue` for queue and log mutations, `drain` for the drain claim.
	 * @return string
	 */
	public static function lock_name( string $purpose ): string {
		global $wpdb;

		$scope = ( defined( 'DB_NAME' ) ? DB_NAME : '' ) . '|' . $wpdb->prefix;

		return 'voris_' . $purpose . '_' . substr( md5( $scope ), 0, 16 );
	}

	/**
	 * Write a store, never autoloaded.
	 *
	 * @param string $option  Option name.
	 * @param array  $entries Entries to store.
	 * @return void
	 */
	private static function write( string $option, array $entries ): void {
		update_option( $option, $entries, false );
	}
}
