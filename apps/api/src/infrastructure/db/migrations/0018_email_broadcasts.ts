import { sql, type Kysely } from "kysely";

/**
 * Emails the admin writes by hand and sends to an audience (everyone, a
 * segment, or chosen learners). Each one is stored here with what it said and
 * who it was aimed at.
 *
 * email_broadcast_recipients holds a row for every learner it's going to, and
 * doubles as the outbox: the email worker claims rows that are pending, sends
 * them and records what became of each, which is what the admin panel shows.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("email_broadcasts")
    .addColumn("id", "uuid", (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn("subject", "varchar(200)", (c) => c.notNull())
    // Everything the admin wrote: heading, message, artwork, button (EmailMessage in domain/email-broadcasts.ts).
    .addColumn("message", "jsonb", (c) => c.notNull())
    .addColumn("audience", "jsonb", (c) => c.notNull())
    .addColumn("learners", "integer", (c) => c.notNull())
    .addColumn("sent_by", "uuid", (c) => c.references("users.id").onDelete("set null"))
    .addColumn("created_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable("email_broadcast_recipients")
    .addColumn("id", "uuid", (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn("broadcast_id", "uuid", (c) => c.notNull().references("email_broadcasts.id").onDelete("cascade"))
    .addColumn("user_id", "uuid", (c) => c.notNull().references("users.id").onDelete("cascade"))
    // pending | sent | failed | skipped
    .addColumn("status", "varchar(16)", (c) => c.notNull().defaultTo("pending"))
    .addColumn("attempts", "integer", (c) => c.notNull().defaultTo(0))
    .addColumn("next_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn("settled_at", "timestamptz")
    .addUniqueConstraint("email_broadcast_recipients_once", ["broadcast_id", "user_id"])
    .execute();
  // What the worker looks for: emails still to go, soonest first.
  await db.schema.createIndex("email_broadcast_recipients_outbox_idx").on("email_broadcast_recipients").column("next_at").where(sql.ref("status"), "=", "pending").execute();
  await db.schema.createIndex("email_broadcast_recipients_user_idx").on("email_broadcast_recipients").column("user_id").execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("email_broadcast_recipients").ifExists().execute();
  await db.schema.dropTable("email_broadcasts").ifExists().execute();
}
