import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE "asset" ADD "reverseAssetId" uuid;`.execute(db);
  await sql`ALTER TABLE "asset" ADD CONSTRAINT "asset_reverseAssetId_fkey" FOREIGN KEY ("reverseAssetId") REFERENCES "asset" ("id") ON UPDATE CASCADE ON DELETE SET NULL;`.execute(
    db,
  );
  await sql`CREATE INDEX "asset_reverseAssetId_idx" ON "asset" ("reverseAssetId");`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP INDEX "asset_reverseAssetId_idx";`.execute(db);
  await sql`ALTER TABLE "asset" DROP CONSTRAINT "asset_reverseAssetId_fkey";`.execute(db);
  await sql`ALTER TABLE "asset" DROP COLUMN "reverseAssetId";`.execute(db);
}
