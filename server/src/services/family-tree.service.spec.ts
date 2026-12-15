import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { FamilyRelative } from 'src/dtos/family-tree.dto.js';
import { FamilyRelationType } from 'src/enum.js';
import { FamilyTreeService } from 'src/services/family-tree.service.js';
import { AuthFactory } from 'test/factories/auth.factory.js';
import { newUuid } from 'test/small.factory.js';
import { ServiceMocks, newTestService } from 'test/utils.js';

describe(FamilyTreeService.name, () => {
  let sut: FamilyTreeService;
  let mocks: ServiceMocks;

  const auth = AuthFactory.create();
  const clusterGroupId = newUuid();

  const tree = (overrides: { ownerId?: string | null; isOwnerMember?: boolean } = {}) => ({
    id: newUuid(),
    clusterGroupId,
    ownerId: auth.user.id,
    isOwnerMember: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    updateId: newUuid(),
    ...overrides,
  });

  const member = (treeId: string, overrides: { personGroupId?: string | null; name?: string } = {}) => ({
    id: newUuid(),
    treeId,
    personGroupId: null,
    name: 'Jan',
    gender: null,
    birthDate: null,
    deathDate: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    updateId: newUuid(),
    ...overrides,
  });

  const relation = (treeId: string, fromMemberId: string, toMemberId: string, type: FamilyRelationType) => ({
    id: newUuid(),
    treeId,
    fromMemberId,
    toMemberId,
    type,
  });

  const mockTree = (value: ReturnType<typeof tree>) => {
    mocks.familyTree.getByUserId.mockResolvedValue(value);
    mocks.familyTree.getMembers.mockResolvedValue([]);
    mocks.familyTree.getRelations.mockResolvedValue([]);
    mocks.familyTree.getCircles.mockResolvedValue([]);
  };

  beforeEach(() => {
    ({ sut, mocks } = newTestService(FamilyTreeService));
    for (const method of ['setOwner', 'createRelation', 'updateMember', 'updateCircle'] as const) {
      mocks.familyTree[method].mockResolvedValue();
    }
  });

  describe('get', () => {
    it('should throw when the cluster group has no family tree', async () => {
      mocks.familyTree.getByUserId.mockResolvedValue(void 0);

      await expect(sut.get(auth)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should only allow the editor to edit', async () => {
      mockTree(tree({ ownerId: newUuid() }));

      await expect(sut.get(auth)).resolves.toMatchObject({ canEdit: false, canClaim: false });
    });

    it('should allow claiming a tree whose editor left the cluster group', async () => {
      mockTree(tree({ ownerId: newUuid(), isOwnerMember: false }));

      await expect(sut.get(auth)).resolves.toMatchObject({ canEdit: false, canClaim: true });
    });
  });

  describe('create', () => {
    it('should make the current user the editor', async () => {
      const value = tree();
      mocks.familyTree.getByUserId.mockResolvedValueOnce(void 0);
      mocks.familyTree.getClusterGroupId.mockResolvedValue(clusterGroupId);
      mocks.familyTree.create.mockResolvedValue(value);
      mockTree(value);

      await expect(sut.create(auth)).resolves.toMatchObject({ id: value.id, canEdit: true });
      expect(mocks.familyTree.create).toHaveBeenCalledWith({ clusterGroupId, ownerId: auth.user.id });
    });

    it('should not create a second tree', async () => {
      mocks.familyTree.getByUserId.mockResolvedValue(tree());

      await expect(sut.create(auth)).rejects.toBeInstanceOf(BadRequestException);
      expect(mocks.familyTree.create).not.toHaveBeenCalled();
    });
  });

  describe('claim', () => {
    it('should not take over a tree whose editor is still a member', async () => {
      mockTree(tree({ ownerId: newUuid() }));

      await expect(sut.claim(auth)).rejects.toBeInstanceOf(ForbiddenException);
      expect(mocks.familyTree.setOwner).not.toHaveBeenCalled();
    });

    it('should take over a tree without an editor', async () => {
      const value = tree({ ownerId: null });
      mockTree(value);

      await sut.claim(auth);

      expect(mocks.familyTree.setOwner).toHaveBeenCalledWith(value.id, auth.user.id);
    });
  });

  describe('updateOwner', () => {
    it('should require the new editor to be in the cluster group', async () => {
      mockTree(tree());
      mocks.familyTree.isClusterGroupMember.mockResolvedValue(false);

      await expect(sut.updateOwner(auth, { userId: newUuid() })).rejects.toBeInstanceOf(BadRequestException);
      expect(mocks.familyTree.setOwner).not.toHaveBeenCalled();
    });
  });

  describe('createMember', () => {
    it('should only allow the editor', async () => {
      mockTree(tree({ ownerId: newUuid() }));

      await expect(sut.createMember(auth, { name: 'Anna' })).rejects.toBeInstanceOf(ForbiddenException);
      expect(mocks.familyTree.createMember).not.toHaveBeenCalled();
    });

    it('should reject people from another cluster group', async () => {
      mockTree(tree());
      mocks.familyTree.getPersonGroupIds.mockResolvedValue(new Set());

      await expect(sut.createMember(auth, { personId: newUuid() })).rejects.toBeInstanceOf(BadRequestException);
      expect(mocks.familyTree.createMember).not.toHaveBeenCalled();
    });

    it('should not add the same person twice', async () => {
      const value = tree();
      const personId = newUuid();
      mockTree(value);
      mocks.familyTree.getPersonGroupIds.mockResolvedValue(new Set([personId]));
      mocks.familyTree.getMembers.mockResolvedValue([
        { ...member(value.id, { personGroupId: personId }), customName: '', hasThumbnail: true },
      ]);

      await expect(sut.createMember(auth, { personId })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('should relate a new parent to the existing member', async () => {
      const value = tree();
      const child = member(value.id);
      const created = member(value.id, { name: 'Anna' });
      mockTree(value);
      mocks.familyTree.getMember.mockResolvedValue(child);
      mocks.familyTree.createMember.mockResolvedValue(created);

      await sut.createMember(auth, {
        name: 'Anna',
        relativeOf: { memberId: child.id, relative: FamilyRelative.Parent },
      });

      expect(mocks.familyTree.createRelation).toHaveBeenCalledWith({
        treeId: value.id,
        fromMemberId: created.id,
        toMemberId: child.id,
        type: FamilyRelationType.Parent,
      });
    });

    it('should not add a third parent', async () => {
      const value = tree();
      const child = member(value.id);
      mockTree(value);
      mocks.familyTree.getMember.mockResolvedValue(child);
      mocks.familyTree.getRelations.mockResolvedValue([
        relation(value.id, newUuid(), child.id, FamilyRelationType.Parent),
        relation(value.id, newUuid(), child.id, FamilyRelationType.Parent),
      ]);

      await expect(
        sut.createMember(auth, { name: 'Anna', relativeOf: { memberId: child.id, relative: FamilyRelative.Parent } }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mocks.familyTree.createMember).not.toHaveBeenCalled();
    });
  });

  describe('updateMember', () => {
    it('should keep a name for members without a linked person', async () => {
      const value = tree();
      const linked = member(value.id, { personGroupId: newUuid(), name: '' });
      mockTree(value);
      mocks.familyTree.getMember.mockResolvedValue(linked);

      await expect(sut.updateMember(auth, linked.id, { personId: null })).rejects.toBeInstanceOf(BadRequestException);
      expect(mocks.familyTree.updateMember).not.toHaveBeenCalled();
    });

    it('should reject a date of death before the stored date of birth', async () => {
      const value = tree();
      const existing = { ...member(value.id), birthDate: new Date('1950-05-01') };
      mockTree(value);
      mocks.familyTree.getMember.mockResolvedValue(existing as any);

      await expect(sut.updateMember(auth, existing.id, { deathDate: '1940-01-01' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('createRelation', () => {
    it('should store symmetric relations in a stable order', async () => {
      const value = tree();
      const [first, second] = [member(value.id), member(value.id)].toSorted((a, b) => a.id.localeCompare(b.id));
      mockTree(value);
      mocks.familyTree.getMember.mockImplementation((id) =>
        Promise.resolve([first, second].find((item) => item.id === id)),
      );

      await sut.createRelation(auth, {
        fromMemberId: second.id,
        toMemberId: first.id,
        type: FamilyRelationType.Sibling,
      });

      expect(mocks.familyTree.createRelation).toHaveBeenCalledWith({
        treeId: value.id,
        fromMemberId: first.id,
        toMemberId: second.id,
        type: FamilyRelationType.Sibling,
      });
    });

    it('should allow only one relation per pair', async () => {
      const value = tree();
      const [first, second] = [member(value.id), member(value.id)];
      mockTree(value);
      mocks.familyTree.getMember.mockImplementation((id) =>
        Promise.resolve([first, second].find((item) => item.id === id)),
      );
      mocks.familyTree.getRelations.mockResolvedValue([
        relation(value.id, first.id, second.id, FamilyRelationType.Partner),
      ]);

      await expect(
        sut.createRelation(auth, { fromMemberId: second.id, toMemberId: first.id, type: FamilyRelationType.Parent }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('should not make a member their own ancestor', async () => {
      const value = tree();
      const [grandparent, parent, child] = [member(value.id), member(value.id), member(value.id)];
      mockTree(value);
      mocks.familyTree.getMember.mockImplementation((id) =>
        Promise.resolve([grandparent, parent, child].find((item) => item.id === id)),
      );
      mocks.familyTree.getRelations.mockResolvedValue([
        relation(value.id, grandparent.id, parent.id, FamilyRelationType.Parent),
        relation(value.id, parent.id, child.id, FamilyRelationType.Parent),
      ]);

      await expect(
        sut.createRelation(auth, {
          fromMemberId: child.id,
          toMemberId: grandparent.id,
          type: FamilyRelationType.Parent,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mocks.familyTree.createRelation).not.toHaveBeenCalled();
    });

    it('should reject members of another tree', async () => {
      const value = tree();
      mockTree(value);
      mocks.familyTree.getMember.mockResolvedValue(member(newUuid()));

      await expect(
        sut.createRelation(auth, {
          fromMemberId: newUuid(),
          toMemberId: newUuid(),
          type: FamilyRelationType.Partner,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('circles', () => {
    it('should reject people from another cluster group', async () => {
      mockTree(tree());
      mocks.familyTree.getPersonGroupIds.mockResolvedValue(new Set());

      await expect(sut.createCircle(auth, { name: 'School', personIds: [newUuid()] })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(mocks.familyTree.createCircle).not.toHaveBeenCalled();
    });

    it('should replace the people of a circle', async () => {
      const value = tree();
      const circleId = newUuid();
      const personIds = [newUuid(), newUuid()];
      mockTree(value);
      mocks.familyTree.getCircle.mockResolvedValue({
        id: circleId,
        treeId: value.id,
        name: 'School',
        createdAt: new Date(),
        updatedAt: new Date(),
        updateId: newUuid(),
      });
      mocks.familyTree.getPersonGroupIds.mockResolvedValue(new Set(personIds));

      await sut.updateCircle(auth, circleId, { personIds });

      expect(mocks.familyTree.updateCircle).toHaveBeenCalledWith(circleId, {
        name: undefined,
        personGroupIds: personIds,
      });
    });
  });

  describe('getThumbnail', () => {
    it('should only serve people from the family tree', async () => {
      mockTree(tree());
      mocks.familyTree.isPersonInTree.mockResolvedValue(false);

      await expect(sut.getThumbnail(auth, newUuid())).rejects.toBeInstanceOf(NotFoundException);
      expect(mocks.familyTree.getThumbnailPath).not.toHaveBeenCalled();
    });
  });
});
