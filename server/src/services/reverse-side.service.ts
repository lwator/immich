import { BadRequestException, Injectable } from '@nestjs/common';
import { BulkIdErrorReason, BulkIdResponseDto } from 'src/dtos/asset-ids.response.dto.js';
import { AssetResponseDto, mapAsset } from 'src/dtos/asset-response.dto.js';
import { AuthDto } from 'src/dtos/auth.dto.js';
import { ReverseSideCandidateResponseDto, ReverseSideLinkDto, ReverseSidePairDto } from 'src/dtos/reverse-side.dto.js';
import { AssetType, AssetVisibility, Permission } from 'src/enum.js';
import { AssetRepository } from 'src/repositories/asset.repository.js';
import { BaseService } from 'src/services/base.service.js';

const SIDE_SUFFIX = /^(.*)_([ab])\.[^.]+$/i;

type PairableAsset = Awaited<ReturnType<AssetRepository['getReverseSideCandidates']>>[number];

const getPairingKey = (asset: PairableAsset) => {
  const match = SIDE_SUFFIX.exec(asset.originalFileName);
  if (!match) {
    return null;
  }

  const [, baseName, side] = match;
  const folder = asset.libraryId ? asset.originalPath.slice(0, asset.originalPath.lastIndexOf('/') + 1) : '';
  return { key: `${folder}${baseName.toLowerCase()}`, baseName, side: side.toLowerCase() as 'a' | 'b' };
};

@Injectable()
export class ReverseSideService extends BaseService {
  async getCandidates(auth: AuthDto): Promise<ReverseSideCandidateResponseDto[]> {
    const assets = await this.assetRepository.getReverseSideCandidates(auth.user.id);

    const groups = new Map<string, { baseName: string; a: PairableAsset[]; b: PairableAsset[] }>();
    for (const asset of assets) {
      const pairing = getPairingKey(asset);
      if (!pairing) {
        continue;
      }

      const group = groups.get(pairing.key) ?? { baseName: pairing.baseName, a: [], b: [] };
      group[pairing.side].push(asset);
      groups.set(pairing.key, group);
    }

    const candidates: ReverseSideCandidateResponseDto[] = [];
    for (const { baseName, a, b } of groups.values()) {
      if (a.length !== 1 || b.length !== 1) {
        continue;
      }

      candidates.push({
        baseName,
        sideA: mapAsset(a[0], { auth }),
        sideB: mapAsset(b[0], { auth }),
      });
    }

    return candidates.sort((left, right) => left.baseName.localeCompare(right.baseName));
  }

  async link(auth: AuthDto, dto: ReverseSideLinkDto): Promise<BulkIdResponseDto[]> {
    const ids = dto.pairs.flatMap(({ frontAssetId, backAssetId }) => [frontAssetId, backAssetId]);
    const allowedIds = await this.checkAccess({ auth, permission: Permission.AssetUpdate, ids });

    const results: BulkIdResponseDto[] = [];
    for (const pair of dto.pairs) {
      if (!allowedIds.has(pair.frontAssetId) || !allowedIds.has(pair.backAssetId)) {
        results.push({ id: pair.frontAssetId, success: false, error: BulkIdErrorReason.NO_PERMISSION });
        continue;
      }

      try {
        results.push(await this.linkPair(auth, pair));
      } catch (error: Error | any) {
        this.logger.error(`Error merging reverse side of ${pair.frontAssetId}: ${error}`, error?.stack);
        results.push({ id: pair.frontAssetId, success: false, error: BulkIdErrorReason.UNKNOWN });
      }
    }

    return results;
  }

  async unlink(auth: AuthDto, id: string): Promise<AssetResponseDto> {
    await this.requireAccess({ auth, permission: Permission.AssetUpdate, ids: [id] });

    const front = await this.assetRepository.getById(id);
    if (!front?.reverseAssetId) {
      throw new BadRequestException('Asset has no reverse side');
    }

    const backId = front.reverseAssetId;
    await this.assetRepository.update({ id: front.id, reverseAssetId: null });
    await this.assetRepository.update({ id: backId, visibility: front.visibility });
    await this.eventRepository.emit('AssetShow', { assetId: backId, userId: auth.user.id });

    return this.getMapped(auth, front.id);
  }

  async swap(auth: AuthDto, id: string): Promise<AssetResponseDto> {
    await this.requireAccess({ auth, permission: Permission.AssetUpdate, ids: [id] });

    const front = await this.assetRepository.getById(id);
    if (!front?.reverseAssetId) {
      throw new BadRequestException('Asset has no reverse side');
    }

    if (front.stackId) {
      throw new BadRequestException('Unstack the asset before switching its sides');
    }

    const back = await this.assetRepository.getById(front.reverseAssetId);
    if (!back) {
      throw new BadRequestException('Reverse side not found');
    }

    await this.assetRepository.update({ id: front.id, reverseAssetId: null });
    await this.assetRepository.update({
      id: back.id,
      reverseAssetId: front.id,
      visibility: front.visibility,
      isFavorite: front.isFavorite,
    });
    await this.assetRepository.update({ id: front.id, visibility: AssetVisibility.Hidden, isFavorite: false });

    const albums = await this.albumRepository.getByAssetId(auth.user.id, front.id);
    for (const album of albums) {
      await this.albumRepository.addAssetIds(album.id, [back.id]);
      await this.albumRepository.removeAssetIds(album.id, [front.id]);
      if (album.albumThumbnailAssetId === front.id) {
        await this.albumRepository.update(album.id, { albumThumbnailAssetId: back.id }, auth.user.id);
      }
    }

    await this.eventRepository.emit('AssetHide', { assetId: front.id, userId: auth.user.id });
    await this.eventRepository.emit('AssetShow', { assetId: back.id, userId: auth.user.id });

    return this.getMapped(auth, back.id);
  }

  private async linkPair(auth: AuthDto, { frontAssetId, backAssetId }: ReverseSidePairDto): Promise<BulkIdResponseDto> {
    const invalid = (errorMessage: string): BulkIdResponseDto => ({
      id: frontAssetId,
      success: false,
      error: BulkIdErrorReason.VALIDATION,
      errorMessage,
    });

    if (frontAssetId === backAssetId) {
      return invalid('An asset cannot be its own reverse side');
    }

    const [front, back] = await Promise.all([
      this.assetRepository.getById(frontAssetId),
      this.assetRepository.getById(backAssetId),
    ]);

    if (!front || !back || front.deletedAt || back.deletedAt) {
      return { id: frontAssetId, success: false, error: BulkIdErrorReason.NOT_FOUND };
    }

    if (front.type !== AssetType.Image || back.type !== AssetType.Image) {
      return invalid('Both sides must be images');
    }

    if (front.reverseAssetId || back.reverseAssetId) {
      return invalid('One of the assets already has a reverse side');
    }

    if (front.visibility === AssetVisibility.Hidden || back.visibility === AssetVisibility.Hidden) {
      return invalid('Hidden assets cannot be merged');
    }

    if (back.stackId) {
      return invalid('The reverse side cannot be part of a stack');
    }

    const existingFront = await this.assetRepository.getByReverseAssetId(back.id);
    if (existingFront) {
      return invalid('The reverse side already belongs to another asset');
    }

    await this.assetRepository.update({ id: back.id, visibility: AssetVisibility.Hidden });
    await this.assetRepository.update({ id: front.id, reverseAssetId: back.id });
    await this.eventRepository.emit('AssetHide', { assetId: back.id, userId: auth.user.id });

    return { id: frontAssetId, success: true };
  }

  private async getMapped(auth: AuthDto, id: string): Promise<AssetResponseDto> {
    const asset = await this.assetRepository.getById(id, { exifInfo: true, tags: true });
    if (!asset) {
      throw new BadRequestException('Asset not found');
    }

    return mapAsset(asset, { auth });
  }
}
