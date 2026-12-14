import { BadRequestException } from '@nestjs/common';
import { BulkIdErrorReason } from 'src/dtos/asset-ids.response.dto.js';
import { AssetType, AssetVisibility } from 'src/enum.js';
import { ReverseSideService } from 'src/services/reverse-side.service.js';
import { AlbumFactory } from 'test/factories/album.factory.js';
import { AssetFactory } from 'test/factories/asset.factory.js';
import { AuthFactory } from 'test/factories/auth.factory.js';
import { ServiceMocks, newTestService } from 'test/utils.js';

describe(ReverseSideService.name, () => {
  let sut: ReverseSideService;
  let mocks: ServiceMocks;

  beforeEach(() => {
    ({ sut, mocks } = newTestService(ReverseSideService));
  });

  describe('getCandidates', () => {
    it('should pair assets whose names differ only by the side suffix', async () => {
      const auth = AuthFactory.create();
      const sideA = AssetFactory.create({ ownerId: auth.user.id, originalFileName: 'scan_001_a.jpg' });
      const sideB = AssetFactory.create({ ownerId: auth.user.id, originalFileName: 'scan_001_b.jpg' });
      const lonely = AssetFactory.create({ ownerId: auth.user.id, originalFileName: 'scan_002_b.jpg' });
      mocks.asset.getReverseSideCandidates.mockResolvedValue([sideA, sideB, lonely] as any);

      const candidates = await sut.getCandidates(auth);

      expect(candidates).toHaveLength(1);
      expect(candidates[0]).toMatchObject({
        baseName: 'scan_001',
        sideA: { id: sideA.id },
        sideB: { id: sideB.id },
      });
    });

    it('should skip ambiguous groups', async () => {
      const auth = AuthFactory.create();
      const assets = [
        AssetFactory.create({ originalFileName: 'scan_001_a.jpg' }),
        AssetFactory.create({ originalFileName: 'scan_001_a.png' }),
        AssetFactory.create({ originalFileName: 'scan_001_b.jpg' }),
      ];
      mocks.asset.getReverseSideCandidates.mockResolvedValue(assets as any);

      await expect(sut.getCandidates(auth)).resolves.toEqual([]);
    });

    it('should not pair files from different folders of an external library', async () => {
      const auth = AuthFactory.create();
      const assets = [
        AssetFactory.create({
          libraryId: 'library-id',
          originalPath: '/one/scan_a.jpg',
          originalFileName: 'scan_a.jpg',
        }),
        AssetFactory.create({
          libraryId: 'library-id',
          originalPath: '/two/scan_b.jpg',
          originalFileName: 'scan_b.jpg',
        }),
      ];
      mocks.asset.getReverseSideCandidates.mockResolvedValue(assets as any);

      await expect(sut.getCandidates(auth)).resolves.toEqual([]);
    });
  });

  describe('link', () => {
    it('should require access to both assets', async () => {
      const auth = AuthFactory.create();
      const [front, back] = [AssetFactory.create(), AssetFactory.create()];
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([front.id]));

      await expect(sut.link(auth, { pairs: [{ frontAssetId: front.id, backAssetId: back.id }] })).resolves.toEqual([
        { id: front.id, success: false, error: BulkIdErrorReason.NO_PERMISSION },
      ]);
      expect(mocks.asset.update).not.toHaveBeenCalled();
    });

    it('should hide the back and link it to the front', async () => {
      const auth = AuthFactory.create();
      const [front, back] = [AssetFactory.create(), AssetFactory.create()];
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([front.id, back.id]));
      mocks.asset.getById.mockImplementation((id) => Promise.resolve(id === front.id ? front : back) as any);
      mocks.asset.getByReverseAssetId.mockResolvedValue(void 0);

      await expect(sut.link(auth, { pairs: [{ frontAssetId: front.id, backAssetId: back.id }] })).resolves.toEqual([
        { id: front.id, success: true },
      ]);

      expect(mocks.asset.update).toHaveBeenCalledWith({ id: back.id, visibility: AssetVisibility.Hidden });
      expect(mocks.asset.update).toHaveBeenCalledWith({ id: front.id, reverseAssetId: back.id });
      expect(mocks.event.emit).toHaveBeenCalledWith('AssetHide', { assetId: back.id, userId: auth.user.id });
    });

    it('should reject videos', async () => {
      const auth = AuthFactory.create();
      const [front, back] = [AssetFactory.create(), AssetFactory.create({ type: AssetType.Video })];
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([front.id, back.id]));
      mocks.asset.getById.mockImplementation((id) => Promise.resolve(id === front.id ? front : back) as any);

      await expect(sut.link(auth, { pairs: [{ frontAssetId: front.id, backAssetId: back.id }] })).resolves.toEqual([
        expect.objectContaining({ id: front.id, success: false, error: BulkIdErrorReason.VALIDATION }),
      ]);
      expect(mocks.asset.update).not.toHaveBeenCalled();
    });

    it('should reject a back that already belongs to another photo', async () => {
      const auth = AuthFactory.create();
      const [front, back, other] = [AssetFactory.create(), AssetFactory.create(), AssetFactory.create()];
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([front.id, back.id]));
      mocks.asset.getById.mockImplementation((id) => Promise.resolve(id === front.id ? front : back) as any);
      mocks.asset.getByReverseAssetId.mockResolvedValue(other as any);

      await expect(sut.link(auth, { pairs: [{ frontAssetId: front.id, backAssetId: back.id }] })).resolves.toEqual([
        expect.objectContaining({ id: front.id, success: false, error: BulkIdErrorReason.VALIDATION }),
      ]);
      expect(mocks.asset.update).not.toHaveBeenCalled();
    });
  });

  describe('unlink', () => {
    it('should fail when the asset has no reverse side', async () => {
      const auth = AuthFactory.create();
      const asset = AssetFactory.create({ ownerId: auth.user.id });
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([asset.id]));
      mocks.asset.getById.mockResolvedValue(asset as any);

      await expect(sut.unlink(auth, asset.id)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('should show the back again with the visibility of the front', async () => {
      const auth = AuthFactory.create();
      const back = AssetFactory.create({ ownerId: auth.user.id, visibility: AssetVisibility.Hidden });
      const front = AssetFactory.create({
        ownerId: auth.user.id,
        reverseAssetId: back.id,
        visibility: AssetVisibility.Archive,
      });
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([front.id]));
      mocks.asset.getById.mockResolvedValue(front as any);

      await sut.unlink(auth, front.id);

      expect(mocks.asset.update).toHaveBeenCalledWith({ id: front.id, reverseAssetId: null });
      expect(mocks.asset.update).toHaveBeenCalledWith({ id: back.id, visibility: AssetVisibility.Archive });
      expect(mocks.event.emit).toHaveBeenCalledWith('AssetShow', { assetId: back.id, userId: auth.user.id });
    });
  });

  describe('swap', () => {
    it('should make the back the new front and move album membership', async () => {
      const auth = AuthFactory.create();
      const back = AssetFactory.create({ ownerId: auth.user.id, visibility: AssetVisibility.Hidden });
      const front = AssetFactory.create({ ownerId: auth.user.id, reverseAssetId: back.id, isFavorite: true });
      const album = AlbumFactory.create({ albumThumbnailAssetId: front.id });
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([front.id]));
      mocks.asset.getById.mockImplementation((id) => Promise.resolve(id === front.id ? front : back) as any);
      mocks.album.getByAssetId.mockResolvedValue([album] as any);

      const result = await sut.swap(auth, front.id);

      expect(result.id).toBe(back.id);
      expect(mocks.asset.update).toHaveBeenCalledWith({ id: front.id, reverseAssetId: null });
      expect(mocks.asset.update).toHaveBeenCalledWith({
        id: back.id,
        reverseAssetId: front.id,
        visibility: AssetVisibility.Timeline,
        isFavorite: true,
      });
      expect(mocks.asset.update).toHaveBeenCalledWith({
        id: front.id,
        visibility: AssetVisibility.Hidden,
        isFavorite: false,
      });
      expect(mocks.album.addAssetIds).toHaveBeenCalledWith(album.id, [back.id]);
      expect(mocks.album.removeAssetIds).toHaveBeenCalledWith(album.id, [front.id]);
      expect(mocks.album.update).toHaveBeenCalledWith(album.id, { albumThumbnailAssetId: back.id }, auth.user.id);
    });

    it('should refuse to swap a stacked asset', async () => {
      const auth = AuthFactory.create();
      const front = AssetFactory.create({ ownerId: auth.user.id, reverseAssetId: 'back-id', stackId: 'stack-id' });
      mocks.access.asset.checkOwnerAccess.mockResolvedValue(new Set([front.id]));
      mocks.asset.getById.mockResolvedValue(front as any);

      await expect(sut.swap(auth, front.id)).rejects.toBeInstanceOf(BadRequestException);
      expect(mocks.asset.update).not.toHaveBeenCalled();
    });
  });
});
