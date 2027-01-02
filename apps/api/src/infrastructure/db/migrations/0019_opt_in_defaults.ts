import { sql, type Kysely } from "kysely";

/**
 * New accounts start outside the leagues and with optional emails (reminders,
 * summaries, news) off, so a username is only shown to others, and news only
 * emailed, once the learner has asked for it. Existing accounts keep what they have.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table users alter column league_opt_in set default false, alter column notify_email_reminders set default false`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table users alter column league_opt_in set default true, alter column notify_email_reminders set default true`.execute(db);
}
