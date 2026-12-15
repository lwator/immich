import { Injectable } from '@nestjs/common';
import { Insertable, Kysely, RawBuilder, Updateable, sql } from 'kysely';
import { jsonArrayFrom } from 'kysely/helpers/postgres';
import { InjectKysely } from 'nestjs-kysely';
import { DummyValue, GenerateSql } from 'src/decorators.js';
import { DB } from 'src/schema/index.js';
import { FamilyTreeMemberTable } from 'src/schema/tables/family-tree-member.table.js';
import { FamilyTreeRelationTable } from 'src/schema/tables/family-tree-relation.table.js';

const displayName = (personGroupId: string, customName: RawBuilder<unknown>) =>
  sql<string>`coalesce(
    ${customName},
    nullif("person"."name", ''),
    (select "named"."name" from "person" as "named" where "named"."personGroupId" = ${sql.ref(personGroupId)} and "named"."name" != '' limit 1),
    ''
  )`;

@Injectable()
export class FamilyTreeRepository {
  constructor(@InjectKysely() private db: Kysely<DB>) {}

  @GenerateSql({ params: [DummyValue.UUID] })
  getByUserId(userId: string) {
    return this.db
      .selectFrom('family_tree')
      .innerJoin('user', 'user.clusterGroupId', 'family_tree.clusterGroupId')
      .selectAll('family_tree')
      .select((eb) =>
        eb
          .exists(
            eb
              .selectFrom('user as owner')
              .whereRef('owner.id', '=', 'family_tree.ownerId')
              .whereRef('owner.clusterGroupId', '=', 'family_tree.clusterGroupId')
              .where('owner.deletedAt', 'is', null),
          )
          .as('isOwnerMember'),
      )
      .where('user.id', '=', userId)
      .executeTakeFirst();
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  getClusterGroupId(userId: string) {
    return this.db
      .selectFrom('user')
      .select('user.clusterGroupId')
      .where('user.id', '=', userId)
      .executeTakeFirstOrThrow()
      .then(({ clusterGroupId }) => clusterGroupId);
  }

  @GenerateSql({ params: [DummyValue.UUID, DummyValue.UUID] })
  async isClusterGroupMember(clusterGroupId: string, userId: string) {
    const user = await this.db
      .selectFrom('user')
      .select('user.id')
      .where('user.id', '=', userId)
      .where('user.clusterGroupId', '=', clusterGroupId)
      .where('user.deletedAt', 'is', null)
      .executeTakeFirst();
    return !!user;
  }

  create(tree: { clusterGroupId: string; ownerId: string }) {
    return this.db.insertInto('family_tree').values(tree).returningAll().executeTakeFirstOrThrow();
  }

  async setOwner(id: string, ownerId: string) {
    await this.db.updateTable('family_tree').set({ ownerId }).where('family_tree.id', '=', id).execute();
  }

  async delete(id: string) {
    await this.db.deleteFrom('family_tree').where('family_tree.id', '=', id).execute();
  }

  @GenerateSql({ params: [DummyValue.UUID, DummyValue.UUID] })
  getMembers(treeId: string, userId: string) {
    return this.db
      .selectFrom('family_tree_member')
      .leftJoin('person', (join) =>
        join.onRef('person.personGroupId', '=', 'family_tree_member.personGroupId').on('person.ownerId', '=', userId),
      )
      .select((eb) => [
        'family_tree_member.id',
        'family_tree_member.personGroupId',
        'family_tree_member.gender',
        'family_tree_member.birthDate',
        'family_tree_member.deathDate',
        'family_tree_member.name as customName',
        displayName('family_tree_member.personGroupId', sql`nullif("family_tree_member"."name", '')`).as('name'),
        eb
          .exists(
            eb
              .selectFrom('person as face')
              .whereRef('face.personGroupId', '=', 'family_tree_member.personGroupId')
              .where('face.thumbnailPath', '!=', ''),
          )
          .$castTo<boolean>()
          .as('hasThumbnail'),
      ])
      .where('family_tree_member.treeId', '=', treeId)
      .orderBy('family_tree_member.createdAt')
      .execute();
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  getRelations(treeId: string) {
    return this.db
      .selectFrom('family_tree_relation')
      .select([
        'family_tree_relation.id',
        'family_tree_relation.fromMemberId',
        'family_tree_relation.toMemberId',
        'family_tree_relation.type',
      ])
      .where('family_tree_relation.treeId', '=', treeId)
      .orderBy('family_tree_relation.createdAt')
      .execute();
  }

  @GenerateSql({ params: [DummyValue.UUID, DummyValue.UUID] })
  getCircles(treeId: string, userId: string) {
    return this.db
      .selectFrom('friend_circle')
      .select(['friend_circle.id', 'friend_circle.name'])
      .select((eb) =>
        jsonArrayFrom(
          eb
            .selectFrom('friend_circle_person')
            .leftJoin('person', (join) =>
              join
                .onRef('person.personGroupId', '=', 'friend_circle_person.personGroupId')
                .on('person.ownerId', '=', userId),
            )
            .select((eb) => [
              'friend_circle_person.personGroupId as id',
              displayName('friend_circle_person.personGroupId', sql`null`).as('name'),
              eb
                .exists(
                  eb
                    .selectFrom('person as face')
                    .whereRef('face.personGroupId', '=', 'friend_circle_person.personGroupId')
                    .where('face.thumbnailPath', '!=', ''),
                )
                .$castTo<boolean>()
                .as('hasThumbnail'),
            ])
            .whereRef('friend_circle_person.circleId', '=', 'friend_circle.id')
            .orderBy('friend_circle_person.createdAt'),
        ).as('people'),
      )
      .where('friend_circle.treeId', '=', treeId)
      .orderBy('friend_circle.createdAt')
      .execute();
  }

  @GenerateSql({ params: [DummyValue.UUID, DummyValue.UUID_SET] })
  async getPersonGroupIds(clusterGroupId: string, ids: string[]) {
    if (ids.length === 0) {
      return new Set<string>();
    }

    const rows = await this.db
      .selectFrom('person_group')
      .select('person_group.id')
      .where('person_group.clusterGroupId', '=', clusterGroupId)
      .where('person_group.id', 'in', ids)
      .execute();
    return new Set(rows.map(({ id }) => id));
  }

  @GenerateSql({ params: [DummyValue.UUID, DummyValue.UUID] })
  isPersonInTree(treeId: string, personGroupId: string) {
    return this.db
      .selectNoFrom((eb) =>
        eb
          .or([
            eb.exists(
              eb
                .selectFrom('family_tree_member')
                .where('family_tree_member.treeId', '=', treeId)
                .where('family_tree_member.personGroupId', '=', personGroupId),
            ),
            eb.exists(
              eb
                .selectFrom('friend_circle_person')
                .innerJoin('friend_circle', 'friend_circle.id', 'friend_circle_person.circleId')
                .where('friend_circle.treeId', '=', treeId)
                .where('friend_circle_person.personGroupId', '=', personGroupId),
            ),
          ])
          .as('found'),
      )
      .executeTakeFirstOrThrow()
      .then(({ found }) => !!found);
  }

  @GenerateSql({ params: [DummyValue.UUID, DummyValue.UUID] })
  getThumbnailPath(personGroupId: string, userId: string) {
    return this.db
      .selectFrom('person')
      .select('person.thumbnailPath')
      .where('person.personGroupId', '=', personGroupId)
      .where('person.thumbnailPath', '!=', '')
      .orderBy(sql`"person"."ownerId" = ${userId}`, 'desc')
      .limit(1)
      .executeTakeFirst()
      .then((person) => person?.thumbnailPath);
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  getMember(id: string) {
    return this.db
      .selectFrom('family_tree_member')
      .selectAll('family_tree_member')
      .where('family_tree_member.id', '=', id)
      .executeTakeFirst();
  }

  createMember(member: Insertable<FamilyTreeMemberTable>) {
    return this.db.insertInto('family_tree_member').values(member).returningAll().executeTakeFirstOrThrow();
  }

  async updateMember(id: string, member: Updateable<FamilyTreeMemberTable>) {
    await this.db.updateTable('family_tree_member').set(member).where('family_tree_member.id', '=', id).execute();
  }

  async deleteMember(id: string) {
    await this.db.deleteFrom('family_tree_member').where('family_tree_member.id', '=', id).execute();
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  getRelation(id: string) {
    return this.db
      .selectFrom('family_tree_relation')
      .selectAll('family_tree_relation')
      .where('family_tree_relation.id', '=', id)
      .executeTakeFirst();
  }

  async createRelation(relation: Insertable<FamilyTreeRelationTable>) {
    await this.db.insertInto('family_tree_relation').values(relation).execute();
  }

  async deleteRelation(id: string) {
    await this.db.deleteFrom('family_tree_relation').where('family_tree_relation.id', '=', id).execute();
  }

  @GenerateSql({ params: [DummyValue.UUID] })
  getCircle(id: string) {
    return this.db
      .selectFrom('friend_circle')
      .selectAll('friend_circle')
      .where('friend_circle.id', '=', id)
      .executeTakeFirst();
  }

  createCircle(circle: { treeId: string; name: string; personGroupIds: string[] }) {
    return this.db.transaction().execute(async (tx) => {
      const { id } = await tx
        .insertInto('friend_circle')
        .values({ treeId: circle.treeId, name: circle.name })
        .returning('friend_circle.id')
        .executeTakeFirstOrThrow();

      if (circle.personGroupIds.length > 0) {
        await tx
          .insertInto('friend_circle_person')
          .values(circle.personGroupIds.map((personGroupId) => ({ circleId: id, personGroupId })))
          .execute();
      }

      return id;
    });
  }

  async updateCircle(id: string, { name, personGroupIds }: { name?: string; personGroupIds?: string[] }) {
    await this.db.transaction().execute(async (tx) => {
      if (name !== undefined) {
        await tx.updateTable('friend_circle').set({ name }).where('friend_circle.id', '=', id).execute();
      }

      if (personGroupIds === undefined) {
        return;
      }

      await tx.deleteFrom('friend_circle_person').where('friend_circle_person.circleId', '=', id).execute();
      if (personGroupIds.length > 0) {
        await tx
          .insertInto('friend_circle_person')
          .values(personGroupIds.map((personGroupId) => ({ circleId: id, personGroupId })))
          .execute();
      }
    });
  }

  async deleteCircle(id: string) {
    await this.db.deleteFrom('friend_circle').where('friend_circle.id', '=', id).execute();
  }
}
