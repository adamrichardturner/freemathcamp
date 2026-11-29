import { sql, type Kysely } from "kysely";

/**
 * Granular notification preferences: per-topic choices (on/off, push, email)
 * kept as the learner's changes over the defaults in code, plus the local hours
 * reminders may arrive in. The existing notify_* columns stay as the switches
 * for a whole group, and notify_email_reminders now covers every optional email.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable("users")
    .addColumn("notification_topics", "jsonb", (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn("reminder_hour_from", "smallint", (c) => c.notNull().defaultTo(9))
    .addColumn("reminder_hour_to", "smallint", (c) => c.notNull().defaultTo(20))
    .execute();
  await sql`alter table users add constraint users_reminder_hours_check check (reminder_hour_from >= 0 and reminder_hour_to <= 24 and reminder_hour_from < reminder_hour_to)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table users drop constraint if exists users_reminder_hours_check`.execute(db);
  await db.schema.alterTable("users").dropColumn("reminder_hour_to").dropColumn("reminder_hour_from").dropColumn("notification_topics").execute();
}
