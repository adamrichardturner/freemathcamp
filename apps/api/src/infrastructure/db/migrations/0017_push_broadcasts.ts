import { sql, type Kysely } from "kysely";

/**
 * Pushes the admin writes by hand and sends to an audience (everyone, a
 * segment, or chosen learners). Each one is stored here with who it was aimed
 * at, and becomes an ordinary notification per learner, linked back by
 * broadcast_id.
 *
 * push_broadcast_devices keeps every device it was aimed at, as that device
 * described itself at the time, and what became of the push there. The push
 * worker sends to those devices alone, and the admin panel reads the same rows
 * to show which accounts and devices a push went to.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("push_broadcasts")
    .addColumn("id", "uuid", (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn("title", "varchar(160)", (c) => c.notNull())
    .addColumn("body", "text", (c) => c.notNull())
    .addColumn("href", "varchar(300)")
    .addColumn("audience", "jsonb", (c) => c.notNull())
    .addColumn("learners", "integer", (c) => c.notNull())
    .addColumn("devices", "integer", (c) => c.notNull())
    .addColumn("sent_by", "uuid", (c) => c.references("users.id").onDelete("set null"))
    .addColumn("created_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable("push_broadcast_devices")
    .addColumn("id", "uuid", (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn("broadcast_id", "uuid", (c) => c.notNull().references("push_broadcasts.id").onDelete("cascade"))
    .addColumn("user_id", "uuid", (c) => c.notNull().references("users.id").onDelete("cascade"))
    // No foreign key: the registration can go (signed out, a new token) while the record of what was sent stays.
    .addColumn("subscription_id", "uuid", (c) => c.notNull())
    .addColumn("platform", "varchar(8)", (c) => c.notNull())
    .addColumn("user_agent", "varchar(300)")
    // pending | sent | failed | gone | skipped
    .addColumn("status", "varchar(16)", (c) => c.notNull().defaultTo("pending"))
    .addColumn("settled_at", "timestamptz")
    .addUniqueConstraint("push_broadcast_devices_once", ["broadcast_id", "subscription_id"])
    .execute();
  await db.schema.createIndex("push_broadcast_devices_learner_idx").on("push_broadcast_devices").columns(["broadcast_id", "user_id"]).execute();

  await db.schema
    .alterTable("notifications")
    .addColumn("broadcast_id", "uuid", (c) => c.references("push_broadcasts.id").onDelete("set null"))
    .execute();
  await db.schema.createIndex("notifications_broadcast_idx").on("notifications").column("broadcast_id").where(sql.ref("broadcast_id"), "is not", null).execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex("notifications_broadcast_idx").ifExists().execute();
  await db.schema.alterTable("notifications").dropColumn("broadcast_id").execute();
  await db.schema.dropTable("push_broadcast_devices").ifExists().execute();
  await db.schema.dropTable("push_broadcasts").ifExists().execute();
}
