import { createZodDto } from 'nestjs-zod';
import z from 'zod';
import { AssetResponseSchema } from 'src/dtos/asset-response.dto.js';

const ReverseSideCandidateSchema = z
  .object({
    baseName: z.string().describe('File name shared by both sides, without the side suffix and extension'),
    sideA: AssetResponseSchema.describe('Asset whose file name ends with "_a"'),
    sideB: AssetResponseSchema.describe('Asset whose file name ends with "_b"'),
  })
  .meta({ id: 'ReverseSideCandidateResponseDto' });

const ReverseSidePairSchema = z
  .object({
    frontAssetId: z.uuidv4().describe('Asset shown in the timeline (obverse)'),
    backAssetId: z.uuidv4().describe('Asset holding the reverse side, hidden from the timeline'),
  })
  .meta({ id: 'ReverseSidePairDto' });

const ReverseSideLinkSchema = z
  .object({
    pairs: z.array(ReverseSidePairSchema).min(1).describe('Pairs of assets to merge'),
  })
  .meta({ id: 'ReverseSideLinkDto' });

export class ReverseSideCandidateResponseDto extends createZodDto(ReverseSideCandidateSchema) {}
export class ReverseSidePairDto extends createZodDto(ReverseSidePairSchema) {}
export class ReverseSideLinkDto extends createZodDto(ReverseSideLinkSchema) {}
