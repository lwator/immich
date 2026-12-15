import {
  Check,
  Column,
  CreateDateColumn,
  ForeignKeyColumn,
  PrimaryGeneratedColumn,
  Table,
  Timestamp,
  Unique,
  UpdateDateColumn,
  type Generated,
} from '@immich/sql-tools';
import { UpdateIdColumn, UpdatedAtTrigger } from 'src/decorators.js';
import { FamilyTreeTable } from 'src/schema/tables/family-tree.table.js';
import { PersonGroupTable } from 'src/schema/tables/person-group.table.js';

@Table('family_tree_member')
@UpdatedAtTrigger('family_tree_member_updatedAt')
@Unique({ columns: ['treeId', 'personGroupId'] })
@Check({ name: 'family_tree_member_gender_chk', expression: `"gender" IN ('male', 'female')` })
@Check({
  name: 'family_tree_member_dates_chk',
  expression: `"deathDate" IS NULL OR "birthDate" IS NULL OR "birthDate" <= "deathDate"`,
})
export class FamilyTreeMemberTable {
  @PrimaryGeneratedColumn()
  id!: Generated<string>;

  @ForeignKeyColumn(() => FamilyTreeTable, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  treeId!: string;

  @ForeignKeyColumn(() => PersonGroupTable, { onDelete: 'SET NULL', onUpdate: 'CASCADE', nullable: true })
  personGroupId!: string | null;

  @Column({ default: '' })
  name!: Generated<string>;

  @Column({ type: 'character varying', nullable: true })
  gender!: string | null;

  @Column({ type: 'date', nullable: true })
  birthDate!: Timestamp | null;

  @Column({ type: 'date', nullable: true })
  deathDate!: Timestamp | null;

  @CreateDateColumn()
  createdAt!: Generated<Timestamp>;

  @UpdateDateColumn()
  updatedAt!: Generated<Timestamp>;

  @UpdateIdColumn()
  updateId!: Generated<string>;
}
