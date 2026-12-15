import { createZodDto } from 'nestjs-zod';
import z from 'zod';
import { FamilyMemberGenderSchema, FamilyRelationTypeSchema } from 'src/enum.js';
import { uniqueIds } from 'src/validation.js';

export enum FamilyRelative {
  Parent = 'parent',
  Child = 'child',
  Partner = 'partner',
  Sibling = 'sibling',
}

const FamilyRelativeSchema = z
  .enum(FamilyRelative)
  .describe('How the new member is related to the existing member')
  .meta({ id: 'FamilyRelative' });

const dateString = z.iso.date().meta({ format: 'date' });

const isDateOrderValid = ({ birthDate, deathDate }: { birthDate?: string | null; deathDate?: string | null }) =>
  !birthDate || !deathDate || birthDate <= deathDate;

const FamilyTreeMemberSchema = z
  .object({
    id: z.uuidv4().describe('Member ID'),
    personId: z.uuidv4().nullable().describe('Linked person ID, null for people without recognized faces'),
    name: z.string().describe('Display name'),
    customName: z.string().describe('Name set in the family tree, empty when the name of the linked person is used'),
    gender: FamilyMemberGenderSchema.nullable(),
    birthDate: dateString.nullable().describe('Date of birth'),
    deathDate: dateString.nullable().describe('Date of death'),
    hasThumbnail: z.boolean().describe('Whether the linked person has a face thumbnail'),
  })
  .meta({ id: 'FamilyTreeMemberResponseDto' });

const FamilyTreeRelationSchema = z
  .object({
    id: z.uuidv4().describe('Relation ID'),
    fromMemberId: z.uuidv4().describe('First member ID, the parent for parent relations'),
    toMemberId: z.uuidv4().describe('Second member ID, the child for parent relations'),
    type: FamilyRelationTypeSchema,
  })
  .meta({ id: 'FamilyTreeRelationResponseDto' });

const FriendCirclePersonSchema = z
  .object({
    id: z.uuidv4().describe('Person ID'),
    name: z.string().describe('Person name'),
    hasThumbnail: z.boolean().describe('Whether the person has a face thumbnail'),
  })
  .meta({ id: 'FriendCirclePersonResponseDto' });

const FriendCircleSchema = z
  .object({
    id: z.uuidv4().describe('Circle ID'),
    name: z.string().describe('Circle name'),
    people: z.array(FriendCirclePersonSchema).describe('People in the circle'),
  })
  .meta({ id: 'FriendCircleResponseDto' });

const FamilyTreeSchema = z
  .object({
    id: z.uuidv4().describe('Family tree ID'),
    ownerId: z.uuidv4().nullable().describe('User who can edit the family tree'),
    canEdit: z.boolean().describe('Whether the current user can edit the family tree'),
    canClaim: z.boolean().describe('Whether the current user can take over the family tree'),
    members: z.array(FamilyTreeMemberSchema).describe('Members of the family tree'),
    relations: z.array(FamilyTreeRelationSchema).describe('Relations between members'),
    circles: z.array(FriendCircleSchema).describe('Circles of friends'),
  })
  .meta({ id: 'FamilyTreeResponseDto' });

const FamilyTreeRelativeSchema = z
  .object({
    memberId: z.uuidv4().describe('Existing member the new member is related to'),
    relative: FamilyRelativeSchema,
  })
  .meta({ id: 'FamilyTreeRelativeDto' });

const FamilyTreeMemberCreateSchema = z
  .object({
    personId: z.uuidv4().optional().describe('Person to link'),
    name: z.string().trim().max(200).optional().describe('Display name, required when no person is linked'),
    gender: FamilyMemberGenderSchema.nullable().optional(),
    birthDate: dateString.nullable().optional().describe('Date of birth'),
    deathDate: dateString.nullable().optional().describe('Date of death'),
    relativeOf: FamilyTreeRelativeSchema.optional().describe('Relate the new member to an existing member'),
  })
  .refine(({ personId, name }) => !!personId || !!name, { message: 'Either personId or name is required' })
  .refine(isDateOrderValid, { message: 'Date of death cannot be before date of birth' })
  .meta({ id: 'FamilyTreeMemberCreateDto' });

const FamilyTreeMemberUpdateSchema = z
  .object({
    personId: z.uuidv4().nullable().optional().describe('Person to link, null to unlink'),
    name: z.string().trim().max(200).optional().describe('Display name'),
    gender: FamilyMemberGenderSchema.nullable().optional(),
    birthDate: dateString.nullable().optional().describe('Date of birth'),
    deathDate: dateString.nullable().optional().describe('Date of death'),
  })
  .refine(isDateOrderValid, { message: 'Date of death cannot be before date of birth' })
  .meta({ id: 'FamilyTreeMemberUpdateDto' });

const FamilyTreeRelationCreateSchema = z
  .object({
    fromMemberId: z.uuidv4().describe('First member ID, the parent for parent relations'),
    toMemberId: z.uuidv4().describe('Second member ID, the child for parent relations'),
    type: FamilyRelationTypeSchema,
  })
  .refine(({ fromMemberId, toMemberId }) => fromMemberId !== toMemberId, {
    message: 'A member cannot be related to themselves',
  })
  .meta({ id: 'FamilyTreeRelationCreateDto' });

const FamilyTreeOwnerUpdateSchema = z
  .object({
    userId: z.uuidv4().describe('Member of the cluster group who becomes the editor'),
  })
  .meta({ id: 'FamilyTreeOwnerUpdateDto' });

const FriendCircleCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(100).describe('Circle name'),
    personIds: uniqueIds.optional().describe('People in the circle'),
  })
  .meta({ id: 'FriendCircleCreateDto' });

const FriendCircleUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional().describe('Circle name'),
    personIds: uniqueIds.optional().describe('People in the circle, replaces the current list'),
  })
  .meta({ id: 'FriendCircleUpdateDto' });

export class FamilyTreeResponseDto extends createZodDto(FamilyTreeSchema) {}
export class FamilyTreeMemberResponseDto extends createZodDto(FamilyTreeMemberSchema) {}
export class FamilyTreeRelationResponseDto extends createZodDto(FamilyTreeRelationSchema) {}
export class FriendCircleResponseDto extends createZodDto(FriendCircleSchema) {}
export class FamilyTreeMemberCreateDto extends createZodDto(FamilyTreeMemberCreateSchema) {}
export class FamilyTreeMemberUpdateDto extends createZodDto(FamilyTreeMemberUpdateSchema) {}
export class FamilyTreeRelationCreateDto extends createZodDto(FamilyTreeRelationCreateSchema) {}
export class FamilyTreeOwnerUpdateDto extends createZodDto(FamilyTreeOwnerUpdateSchema) {}
export class FriendCircleCreateDto extends createZodDto(FriendCircleCreateSchema) {}
export class FriendCircleUpdateDto extends createZodDto(FriendCircleUpdateSchema) {}
