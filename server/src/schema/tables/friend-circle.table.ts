import {
  Column,
  CreateDateColumn,
  ForeignKeyColumn,
  PrimaryGeneratedColumn,
  Table,
  Timestamp,
  UpdateDateColumn,
  type Generated,
} from '@immich/sql-tools';
import { UpdateIdColumn, UpdatedAtTrigger } from 'src/decorators.js';
import { FamilyTreeTable } from 'src/schema/tables/family-tree.table.js';

@Table('friend_circle')
@UpdatedAtTrigger('friend_circle_updatedAt')
export class FriendCircleTable {
  @PrimaryGeneratedColumn()
  id!: Generated<string>;

  @ForeignKeyColumn(() => FamilyTreeTable, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  treeId!: string;

  @Column()
  name!: string;

  @CreateDateColumn()
  createdAt!: Generated<Timestamp>;

  @UpdateDateColumn()
  updatedAt!: Generated<Timestamp>;

  @UpdateIdColumn()
  updateId!: Generated<string>;
}
