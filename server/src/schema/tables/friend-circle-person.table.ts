import { CreateDateColumn, ForeignKeyColumn, Table, Timestamp, type Generated } from '@immich/sql-tools';
import { FriendCircleTable } from 'src/schema/tables/friend-circle.table.js';
import { PersonGroupTable } from 'src/schema/tables/person-group.table.js';

@Table('friend_circle_person')
export class FriendCirclePersonTable {
  @ForeignKeyColumn(() => FriendCircleTable, { onDelete: 'CASCADE', onUpdate: 'CASCADE', primary: true })
  circleId!: string;

  @ForeignKeyColumn(() => PersonGroupTable, { onDelete: 'CASCADE', onUpdate: 'CASCADE', primary: true })
  personGroupId!: string;

  @CreateDateColumn()
  createdAt!: Generated<Timestamp>;
}
