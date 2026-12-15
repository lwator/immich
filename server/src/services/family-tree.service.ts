import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthDto } from 'src/dtos/auth.dto.js';
import {
  FamilyRelative,
  FamilyTreeMemberCreateDto,
  FamilyTreeMemberUpdateDto,
  FamilyTreeOwnerUpdateDto,
  FamilyTreeRelationCreateDto,
  FamilyTreeResponseDto,
  FriendCircleCreateDto,
  FriendCircleUpdateDto,
} from 'src/dtos/family-tree.dto.js';
import { CacheControl, FamilyMemberGender, FamilyRelationType } from 'src/enum.js';
import { FamilyTreeRepository } from 'src/repositories/family-tree.repository.js';
import { BaseService } from 'src/services/base.service.js';
import { asDateString } from 'src/utils/date.js';
import { ImmichFileResponse } from 'src/utils/file.js';
import { mimeTypes } from 'src/utils/mime-types.js';

type FamilyTree = NonNullable<Awaited<ReturnType<FamilyTreeRepository['getByUserId']>>>;
type Relation = Awaited<ReturnType<FamilyTreeRepository['getRelations']>>[number];
type NewRelation = { fromMemberId: string; toMemberId: string; type: FamilyRelationType };

const MAX_PARENTS = 2;

const isSymmetric = (type: FamilyRelationType) => type !== FamilyRelationType.Parent;

const normalizeRelation = (relation: NewRelation): NewRelation => {
  if (isSymmetric(relation.type) && relation.fromMemberId > relation.toMemberId) {
    return { ...relation, fromMemberId: relation.toMemberId, toMemberId: relation.fromMemberId };
  }
  return relation;
};

const isAncestor = (relations: Relation[], ancestorId: string, memberId: string) => {
  const parentsOf = new Map<string, string[]>();
  for (const relation of relations) {
    if (relation.type === FamilyRelationType.Parent) {
      parentsOf.set(relation.toMemberId, [...(parentsOf.get(relation.toMemberId) ?? []), relation.fromMemberId]);
    }
  }

  const visited = new Set<string>();
  const queue = [memberId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const parentId of parentsOf.get(current) ?? []) {
      if (parentId === ancestorId) {
        return true;
      }
      if (visited.has(parentId)) {
        continue;
      }

      visited.add(parentId);
      queue.push(parentId);
    }
  }

  return false;
};

const countParents = (relations: Relation[], memberId: string) =>
  relations.filter(({ type, toMemberId }) => type === FamilyRelationType.Parent && toMemberId === memberId).length;

const toRelation = (newMemberId: string, memberId: string, relative: FamilyRelative): NewRelation => {
  switch (relative) {
    case FamilyRelative.Parent: {
      return { fromMemberId: newMemberId, toMemberId: memberId, type: FamilyRelationType.Parent };
    }
    case FamilyRelative.Child: {
      return { fromMemberId: memberId, toMemberId: newMemberId, type: FamilyRelationType.Parent };
    }
    case FamilyRelative.Partner: {
      return { fromMemberId: newMemberId, toMemberId: memberId, type: FamilyRelationType.Partner };
    }
    case FamilyRelative.Sibling: {
      return { fromMemberId: newMemberId, toMemberId: memberId, type: FamilyRelationType.Sibling };
    }
  }
};

@Injectable()
export class FamilyTreeService extends BaseService {
  async get(auth: AuthDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findTree(auth);
    return this.toResponse(auth, tree);
  }

  async create(auth: AuthDto): Promise<FamilyTreeResponseDto> {
    const existing = await this.familyTreeRepository.getByUserId(auth.user.id);
    if (existing) {
      throw new BadRequestException('A family tree already exists for this cluster group');
    }

    const clusterGroupId = await this.familyTreeRepository.getClusterGroupId(auth.user.id);
    await this.familyTreeRepository.create({ clusterGroupId, ownerId: auth.user.id });
    return this.get(auth);
  }

  async delete(auth: AuthDto): Promise<void> {
    const tree = await this.findEditableTree(auth);
    await this.familyTreeRepository.delete(tree.id);
  }

  async updateOwner(auth: AuthDto, { userId }: FamilyTreeOwnerUpdateDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    if (!(await this.familyTreeRepository.isClusterGroupMember(tree.clusterGroupId, userId))) {
      throw new BadRequestException('The new editor must be a member of the cluster group');
    }

    await this.familyTreeRepository.setOwner(tree.id, userId);
    return this.get(auth);
  }

  async claim(auth: AuthDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findTree(auth);
    if (!this.canClaim(auth, tree)) {
      throw new ForbiddenException('The family tree already has an editor');
    }

    await this.familyTreeRepository.setOwner(tree.id, auth.user.id);
    return this.get(auth);
  }

  async createMember(auth: AuthDto, dto: FamilyTreeMemberCreateDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);

    if (dto.personId) {
      await this.requirePeopleInTree(tree, [dto.personId]);
      await this.requirePersonNotMember(auth, tree, dto.personId);
    }

    if (dto.relativeOf) {
      const relative = await this.findMember(tree, dto.relativeOf.memberId);
      if (dto.relativeOf.relative === FamilyRelative.Parent) {
        const relations = await this.familyTreeRepository.getRelations(tree.id);
        if (countParents(relations, relative.id) >= MAX_PARENTS) {
          throw new BadRequestException('A member cannot have more than two parents');
        }
      }
    }

    const member = await this.familyTreeRepository.createMember({
      treeId: tree.id,
      personGroupId: dto.personId ?? null,
      name: dto.name ?? '',
      gender: dto.gender ?? null,
      birthDate: dto.birthDate ?? null,
      deathDate: dto.deathDate ?? null,
    });

    if (dto.relativeOf) {
      const relation = normalizeRelation(toRelation(member.id, dto.relativeOf.memberId, dto.relativeOf.relative));
      await this.familyTreeRepository.createRelation({ treeId: tree.id, ...relation });
    }

    return this.get(auth);
  }

  async updateMember(auth: AuthDto, id: string, dto: FamilyTreeMemberUpdateDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    const member = await this.findMember(tree, id);

    if (dto.personId && dto.personId !== member.personGroupId) {
      await this.requirePeopleInTree(tree, [dto.personId]);
      await this.requirePersonNotMember(auth, tree, dto.personId);
    }

    const personGroupId = dto.personId === undefined ? member.personGroupId : dto.personId;
    const name = dto.name ?? member.name;
    if (!personGroupId && !name) {
      throw new BadRequestException('A member without a linked person needs a name');
    }

    const birthDate = dto.birthDate === undefined ? asDateString(member.birthDate) : dto.birthDate;
    const deathDate = dto.deathDate === undefined ? asDateString(member.deathDate) : dto.deathDate;
    if (birthDate && deathDate && birthDate > deathDate) {
      throw new BadRequestException('Date of death cannot be before date of birth');
    }

    await this.familyTreeRepository.updateMember(id, {
      personGroupId,
      name,
      gender: dto.gender === undefined ? member.gender : dto.gender,
      birthDate,
      deathDate,
    });

    return this.get(auth);
  }

  async deleteMember(auth: AuthDto, id: string): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    await this.findMember(tree, id);
    await this.familyTreeRepository.deleteMember(id);
    return this.get(auth);
  }

  async createRelation(auth: AuthDto, dto: FamilyTreeRelationCreateDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    await this.findMember(tree, dto.fromMemberId);
    await this.findMember(tree, dto.toMemberId);

    const relations = await this.familyTreeRepository.getRelations(tree.id);
    const relation = normalizeRelation(dto);

    const isPairRelated = relations.some(
      ({ fromMemberId, toMemberId }) =>
        (fromMemberId === relation.fromMemberId && toMemberId === relation.toMemberId) ||
        (fromMemberId === relation.toMemberId && toMemberId === relation.fromMemberId),
    );
    if (isPairRelated) {
      throw new BadRequestException('These members are already related');
    }

    if (relation.type === FamilyRelationType.Parent) {
      if (countParents(relations, relation.toMemberId) >= MAX_PARENTS) {
        throw new BadRequestException('A member cannot have more than two parents');
      }
      if (isAncestor(relations, relation.toMemberId, relation.fromMemberId)) {
        throw new BadRequestException('A member cannot be their own ancestor');
      }
    }

    await this.familyTreeRepository.createRelation({ treeId: tree.id, ...relation });
    return this.get(auth);
  }

  async deleteRelation(auth: AuthDto, id: string): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    const relation = await this.familyTreeRepository.getRelation(id);
    if (!relation || relation.treeId !== tree.id) {
      throw new NotFoundException('Relation not found');
    }

    await this.familyTreeRepository.deleteRelation(id);
    return this.get(auth);
  }

  async createCircle(auth: AuthDto, dto: FriendCircleCreateDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    const personGroupIds = dto.personIds ?? [];
    await this.requirePeopleInTree(tree, personGroupIds);

    await this.familyTreeRepository.createCircle({ treeId: tree.id, name: dto.name, personGroupIds });
    return this.get(auth);
  }

  async updateCircle(auth: AuthDto, id: string, dto: FriendCircleUpdateDto): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    await this.findCircle(tree, id);
    if (dto.personIds) {
      await this.requirePeopleInTree(tree, dto.personIds);
    }

    await this.familyTreeRepository.updateCircle(id, { name: dto.name, personGroupIds: dto.personIds });
    return this.get(auth);
  }

  async deleteCircle(auth: AuthDto, id: string): Promise<FamilyTreeResponseDto> {
    const tree = await this.findEditableTree(auth);
    await this.findCircle(tree, id);
    await this.familyTreeRepository.deleteCircle(id);
    return this.get(auth);
  }

  async getThumbnail(auth: AuthDto, personGroupId: string): Promise<ImmichFileResponse> {
    const tree = await this.findTree(auth);
    if (!(await this.familyTreeRepository.isPersonInTree(tree.id, personGroupId))) {
      throw new NotFoundException('Person not found in the family tree');
    }

    const thumbnailPath = await this.familyTreeRepository.getThumbnailPath(personGroupId, auth.user.id);
    if (!thumbnailPath) {
      throw new NotFoundException();
    }

    return new ImmichFileResponse({
      path: thumbnailPath,
      contentType: mimeTypes.lookup(thumbnailPath),
      cacheControl: CacheControl.PrivateWithoutCache,
    });
  }

  private async findTree(auth: AuthDto): Promise<FamilyTree> {
    const tree = await this.familyTreeRepository.getByUserId(auth.user.id);
    if (!tree) {
      throw new NotFoundException('Family tree not found');
    }
    return tree;
  }

  private async findEditableTree(auth: AuthDto): Promise<FamilyTree> {
    const tree = await this.findTree(auth);
    if (tree.ownerId !== auth.user.id) {
      throw new ForbiddenException('Only the editor of the family tree can change it');
    }
    return tree;
  }

  private async findMember(tree: FamilyTree, id: string) {
    const member = await this.familyTreeRepository.getMember(id);
    if (!member || member.treeId !== tree.id) {
      throw new NotFoundException('Family tree member not found');
    }
    return member;
  }

  private async findCircle(tree: FamilyTree, id: string) {
    const circle = await this.familyTreeRepository.getCircle(id);
    if (!circle || circle.treeId !== tree.id) {
      throw new NotFoundException('Circle not found');
    }
    return circle;
  }

  private async requirePeopleInTree(tree: FamilyTree, personGroupIds: string[]) {
    const found = await this.familyTreeRepository.getPersonGroupIds(tree.clusterGroupId, personGroupIds);
    if (personGroupIds.some((id) => !found.has(id))) {
      throw new BadRequestException('People must belong to the cluster group of the family tree');
    }
  }

  private async requirePersonNotMember(auth: AuthDto, tree: FamilyTree, personGroupId: string) {
    const members = await this.familyTreeRepository.getMembers(tree.id, auth.user.id);
    if (members.some((member) => member.personGroupId === personGroupId)) {
      throw new BadRequestException('This person is already in the family tree');
    }
  }

  private canClaim(auth: AuthDto, tree: FamilyTree) {
    return tree.ownerId !== auth.user.id && (!tree.ownerId || !tree.isOwnerMember);
  }

  private async toResponse(auth: AuthDto, tree: FamilyTree): Promise<FamilyTreeResponseDto> {
    const [members, relations, circles] = await Promise.all([
      this.familyTreeRepository.getMembers(tree.id, auth.user.id),
      this.familyTreeRepository.getRelations(tree.id),
      this.familyTreeRepository.getCircles(tree.id, auth.user.id),
    ]);

    return {
      id: tree.id,
      ownerId: tree.ownerId,
      canEdit: tree.ownerId === auth.user.id,
      canClaim: this.canClaim(auth, tree),
      members: members.map((member) => ({
        id: member.id,
        personId: member.personGroupId,
        name: member.name,
        customName: member.customName,
        gender: member.gender as FamilyMemberGender | null,
        birthDate: asDateString(member.birthDate),
        deathDate: asDateString(member.deathDate),
        hasThumbnail: member.hasThumbnail,
      })),
      relations: relations.map((relation) => ({ ...relation, type: relation.type as FamilyRelationType })),
      circles,
    };
  }
}
