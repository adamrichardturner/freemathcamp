import { sql, type Kysely } from "kysely";

/**
 * How each account began: in the iOS app or on the web, with a password,
 * Google or Apple, and on what device (the user agent of the sign-up request).
 * For the admin panel.
 *
 * Existing accounts are filled in where the evidence survives: a session
 * started within ten minutes of the account (its sign-up session) gives the
 * device and platform, and a provider linked in the same window gives the
 * method. Sign in with Apple only exists in the app, so it implies iOS.
 * Everything else stays null, shown as "Unknown".
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable("users")
    .addColumn("signup_platform", "varchar(8)", (c) => c.check(sql`signup_platform in ('web', 'ios')`))
    .addColumn("signup_method", "varchar(8)", (c) => c.check(sql`signup_method in ('password', 'google', 'apple')`))
    .addColumn("signup_user_agent", "varchar(300)")
    .execute();
  await sql`
    update users u set
      signup_user_agent = s.user_agent,
      signup_platform = case when s.user_agent ~ '^FreeMathCamp/|CFNetwork' then 'ios' else 'web' end
    from (
      select distinct on (s.user_id) s.user_id, s.user_agent
      from sessions s join users u on u.id = s.user_id
      where s.user_agent is not null and s.created_at between u.created_at - interval '1 minute' and u.created_at + interval '10 minutes'
      order by s.user_id, s.created_at
    ) s
    where s.user_id = u.id
  `.execute(db);
  await sql`
    update users u set signup_method = coalesce(
      (select o.provider from oauth_accounts o
       where o.user_id = u.id and o.created_at between u.created_at - interval '1 minute' and u.created_at + interval '10 minutes'
       order by o.created_at limit 1),
      case when u.password_hash is not null then 'password' end
    )
  `.execute(db);
  await sql`update users set signup_platform = 'ios' where signup_platform is null and signup_method = 'apple'`.execute(db);
  await db.schema.createIndex("users_signup_platform_idx").on("users").column("signup_platform").execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex("users_signup_platform_idx").ifExists().execute();
  await db.schema.alterTable("users").dropColumn("signup_platform").dropColumn("signup_method").dropColumn("signup_user_agent").execute();
}
