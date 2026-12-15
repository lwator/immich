import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`CREATE TABLE "family_tree" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "clusterGroupId" uuid NOT NULL,
  "ownerId" uuid,
  "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
  "updatedAt" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "family_tree_clusterGroupId_fkey" FOREIGN KEY ("clusterGroupId") REFERENCES "cluster_group" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "family_tree_clusterGroupId_uq" UNIQUE ("clusterGroupId"),
  CONSTRAINT "family_tree_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user" ("id") ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "family_tree_pkey" PRIMARY KEY ("id")
);`.execute(db);
  await sql`CREATE INDEX "family_tree_ownerId_idx" ON "family_tree" ("ownerId");`.execute(db);
  await sql`CREATE OR REPLACE TRIGGER "family_tree_updatedAt"
  BEFORE UPDATE ON "family_tree"
  FOR EACH ROW
  EXECUTE FUNCTION updated_at();`.execute(db);
  await sql`CREATE TABLE "family_tree_member" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "treeId" uuid NOT NULL,
  "personGroupId" uuid,
  "name" character varying NOT NULL DEFAULT '',
  "gender" character varying,
  "birthDate" date,
  "deathDate" date,
  "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
  "updatedAt" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "family_tree_member_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "family_tree" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "family_tree_member_personGroupId_fkey" FOREIGN KEY ("personGroupId") REFERENCES "person_group" ("id") ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT "family_tree_member_treeId_personGroupId_uq" UNIQUE ("treeId", "personGroupId"),
  CONSTRAINT "family_tree_member_dates_chk" CHECK ("deathDate" IS NULL OR "birthDate" IS NULL OR "birthDate" <= "deathDate"),
  CONSTRAINT "family_tree_member_gender_chk" CHECK ("gender" IN ('male', 'female')),
  CONSTRAINT "family_tree_member_pkey" PRIMARY KEY ("id")
);`.execute(db);
  await sql`CREATE INDEX "family_tree_member_treeId_idx" ON "family_tree_member" ("treeId");`.execute(db);
  await sql`CREATE INDEX "family_tree_member_personGroupId_idx" ON "family_tree_member" ("personGroupId");`.execute(db);
  await sql`CREATE OR REPLACE TRIGGER "family_tree_member_updatedAt"
  BEFORE UPDATE ON "family_tree_member"
  FOR EACH ROW
  EXECUTE FUNCTION updated_at();`.execute(db);
  await sql`CREATE TABLE "family_tree_relation" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "treeId" uuid NOT NULL,
  "fromMemberId" uuid NOT NULL,
  "toMemberId" uuid NOT NULL,
  "type" character varying NOT NULL,
  "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "family_tree_relation_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "family_tree" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "family_tree_relation_fromMemberId_fkey" FOREIGN KEY ("fromMemberId") REFERENCES "family_tree_member" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "family_tree_relation_toMemberId_fkey" FOREIGN KEY ("toMemberId") REFERENCES "family_tree_member" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "family_tree_relation_fromMemberId_toMemberId_type_uq" UNIQUE ("fromMemberId", "toMemberId", "type"),
  CONSTRAINT "family_tree_relation_type_chk" CHECK ("type" IN ('parent', 'partner', 'sibling')),
  CONSTRAINT "family_tree_relation_self_chk" CHECK ("fromMemberId" != "toMemberId"),
  CONSTRAINT "family_tree_relation_pkey" PRIMARY KEY ("id")
);`.execute(db);
  await sql`CREATE INDEX "family_tree_relation_treeId_idx" ON "family_tree_relation" ("treeId");`.execute(db);
  await sql`CREATE INDEX "family_tree_relation_fromMemberId_idx" ON "family_tree_relation" ("fromMemberId");`.execute(db);
  await sql`CREATE INDEX "family_tree_relation_toMemberId_idx" ON "family_tree_relation" ("toMemberId");`.execute(db);
  await sql`CREATE TABLE "friend_circle" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "treeId" uuid NOT NULL,
  "name" character varying NOT NULL,
  "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
  "updatedAt" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "friend_circle_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "family_tree" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "friend_circle_pkey" PRIMARY KEY ("id")
);`.execute(db);
  await sql`CREATE INDEX "friend_circle_treeId_idx" ON "friend_circle" ("treeId");`.execute(db);
  await sql`CREATE OR REPLACE TRIGGER "friend_circle_updatedAt"
  BEFORE UPDATE ON "friend_circle"
  FOR EACH ROW
  EXECUTE FUNCTION updated_at();`.execute(db);
  await sql`CREATE TABLE "friend_circle_person" (
  "circleId" uuid NOT NULL,
  "personGroupId" uuid NOT NULL,
  "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "friend_circle_person_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "friend_circle" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "friend_circle_person_personGroupId_fkey" FOREIGN KEY ("personGroupId") REFERENCES "person_group" ("id") ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT "friend_circle_person_pkey" PRIMARY KEY ("circleId", "personGroupId")
);`.execute(db);
  await sql`CREATE INDEX "friend_circle_person_circleId_idx" ON "friend_circle_person" ("circleId");`.execute(db);
  await sql`CREATE INDEX "friend_circle_person_personGroupId_idx" ON "friend_circle_person" ("personGroupId");`.execute(db);
  await sql`INSERT INTO "migration_overrides" ("name", "value") VALUES ('trigger_family_tree_updatedAt', '{"type":"trigger","name":"family_tree_updatedAt","sql":"CREATE OR REPLACE TRIGGER \\"family_tree_updatedAt\\"\\n  BEFORE UPDATE ON \\"family_tree\\"\\n  FOR EACH ROW\\n  EXECUTE FUNCTION updated_at();"}'::jsonb);`.execute(db);
  await sql`INSERT INTO "migration_overrides" ("name", "value") VALUES ('trigger_family_tree_member_updatedAt', '{"type":"trigger","name":"family_tree_member_updatedAt","sql":"CREATE OR REPLACE TRIGGER \\"family_tree_member_updatedAt\\"\\n  BEFORE UPDATE ON \\"family_tree_member\\"\\n  FOR EACH ROW\\n  EXECUTE FUNCTION updated_at();"}'::jsonb);`.execute(db);
  await sql`INSERT INTO "migration_overrides" ("name", "value") VALUES ('trigger_friend_circle_updatedAt', '{"type":"trigger","name":"friend_circle_updatedAt","sql":"CREATE OR REPLACE TRIGGER \\"friend_circle_updatedAt\\"\\n  BEFORE UPDATE ON \\"friend_circle\\"\\n  FOR EACH ROW\\n  EXECUTE FUNCTION updated_at();"}'::jsonb);`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE "family_tree_relation";`.execute(db);
  await sql`DROP TABLE "family_tree_member";`.execute(db);
  await sql`DROP TABLE "friend_circle_person";`.execute(db);
  await sql`DROP TABLE "friend_circle";`.execute(db);
  await sql`DROP TABLE "family_tree";`.execute(db);
  await sql`DELETE FROM "migration_overrides" WHERE "name" = 'trigger_family_tree_updatedAt';`.execute(db);
  await sql`DELETE FROM "migration_overrides" WHERE "name" = 'trigger_family_tree_member_updatedAt';`.execute(db);
  await sql`DELETE FROM "migration_overrides" WHERE "name" = 'trigger_friend_circle_updatedAt';`.execute(db);
}
