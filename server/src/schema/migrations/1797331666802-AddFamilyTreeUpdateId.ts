import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE "family_tree" ADD "updateId" uuid NOT NULL DEFAULT immich_uuid_v7();`.execute(db);
  await sql`ALTER TABLE "family_tree_member" ADD "updateId" uuid NOT NULL DEFAULT immich_uuid_v7();`.execute(db);
  await sql`ALTER TABLE "friend_circle" ADD "updateId" uuid NOT NULL DEFAULT immich_uuid_v7();`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE "family_tree" DROP COLUMN "updateId";`.execute(db);
  await sql`ALTER TABLE "family_tree_member" DROP COLUMN "updateId";`.execute(db);
  await sql`ALTER TABLE "friend_circle" DROP COLUMN "updateId";`.execute(db);
}
