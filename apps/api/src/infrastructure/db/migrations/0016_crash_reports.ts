import { sql, type Kysely } from "kysely";

/**
 * Crash and error reports from the iOS app: JavaScript errors it catches itself
 * and the crash diagnostics iOS hands it through MetricKit on the next launch.
 * Reports aren't tied to an account; install_id is a random id the app makes,
 * so the same crash on one phone can be told apart from many phones. Kept for
 * 90 days (see the prune job).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("crash_reports")
    .addColumn("id", "uuid", (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn("install_id", "uuid")
    .addColumn("kind", "text", (c) => c.notNull())
    .addColumn("message", "text", (c) => c.notNull())
    .addColumn("stack", "text")
    .addColumn("platform", "text", (c) => c.notNull())
    .addColumn("app_version", "text")
    .addColumn("build", "text")
    .addColumn("os_version", "text")
    .addColumn("device", "text")
    .addColumn("route", "text")
    .addColumn("link", "text")
    .addColumn("details", "jsonb")
    .addColumn("occurred_at", "timestamptz", (c) => c.notNull())
    .addColumn("received_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema.createIndex("crash_reports_received_idx").on("crash_reports").column("received_at").execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("crash_reports").ifExists().execute();
}
