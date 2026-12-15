import {
  Check,
  Column,
  CreateDateColumn,
  ForeignKeyColumn,
  PrimaryGeneratedColumn,
  Table,
  Timestamp,
  Unique,
  type Generated,
} from '@immich/sql-tools';
import { FamilyTreeMemberTable } from 'src/schema/tables/family-tree-member.table.js';
import { FamilyTreeTable } from 'src/schema/tables/family-tree.table.js';

@Table('family_tree_relation')
@Unique({ columns: ['fromMemberId', 'toMemberId', 'type'] })
@Check({ name: 'family_tree_relation_self_chk', expression: `"fromMemberId" != "toMemberId"` })
@Check({ name: 'family_tree_relation_type_chk', expression: `"type" IN ('parent', 'partner', 'sibling')` })
export class FamilyTreeRelationTable {
  @PrimaryGeneratedColumn()
  id!: Generated<string>;

  @ForeignKeyColumn(() => FamilyTreeTable, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  treeId!: string;

  @ForeignKeyColumn(() => FamilyTreeMemberTable, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  fromMemberId!: string;

  @ForeignKeyColumn(() => FamilyTreeMemberTable, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  toMemberId!: string;

  @Column({ type: 'character varying' })
  type!: string;

  @CreateDateColumn()
  createdAt!: Generated<Timestamp>;
}
