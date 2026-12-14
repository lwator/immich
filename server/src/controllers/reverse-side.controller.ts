import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Endpoint, HistoryBuilder } from 'src/decorators.js';
import { BulkIdResponseDto } from 'src/dtos/asset-ids.response.dto.js';
import { AssetResponseDto } from 'src/dtos/asset-response.dto.js';
import type { AuthDto } from 'src/dtos/auth.dto.js';
import { ReverseSideCandidateResponseDto, ReverseSideLinkDto } from 'src/dtos/reverse-side.dto.js';
import { ApiTag, Permission } from 'src/enum.js';
import { Auth, Authenticated } from 'src/middleware/auth.guard.js';
import { ReverseSideService } from 'src/services/reverse-side.service.js';
import { UUIDParamDto } from 'src/validation.js';

@ApiTags(ApiTag.ReverseSides)
@Controller('reverse-sides')
export class ReverseSideController {
  constructor(private service: ReverseSideService) {}

  @Get('candidates')
  @Authenticated({ permission: Permission.AssetRead })
  @Endpoint({
    summary: 'Retrieve reverse side candidates',
    description:
      'Find pairs of images whose file names differ only by an "_a" or "_b" suffix, as produced by scanners that save both sides of a photo.',
    history: new HistoryBuilder().added('v3.5.0').alpha('v3.5.0'),
  })
  getReverseSideCandidates(@Auth() auth: AuthDto): Promise<ReverseSideCandidateResponseDto[]> {
    return this.service.getCandidates(auth);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @Authenticated({ permission: Permission.AssetUpdate })
  @Endpoint({
    summary: 'Merge reverse sides',
    description:
      'Merge pairs of assets into one photo. The back asset is hidden from the timeline and shown as the reverse side of the front asset.',
    history: new HistoryBuilder().added('v3.5.0').alpha('v3.5.0'),
  })
  linkReverseSides(@Auth() auth: AuthDto, @Body() dto: ReverseSideLinkDto): Promise<BulkIdResponseDto[]> {
    return this.service.link(auth, dto);
  }

  @Delete(':id')
  @Authenticated({ permission: Permission.AssetUpdate })
  @Endpoint({
    summary: 'Separate reverse side',
    description: 'Detach the reverse side from an asset and show it in the timeline again.',
    history: new HistoryBuilder().added('v3.5.0').alpha('v3.5.0'),
  })
  unlinkReverseSide(@Auth() auth: AuthDto, @Param() { id }: UUIDParamDto): Promise<AssetResponseDto> {
    return this.service.unlink(auth, id);
  }

  @Post(':id/swap')
  @HttpCode(HttpStatus.OK)
  @Authenticated({ permission: Permission.AssetUpdate })
  @Endpoint({
    summary: 'Swap obverse and reverse',
    description:
      'Make the reverse side the visible front of the photo. Albums and favorite status move to the new front. Returns the new front asset.',
    history: new HistoryBuilder().added('v3.5.0').alpha('v3.5.0'),
  })
  swapReverseSide(@Auth() auth: AuthDto, @Param() { id }: UUIDParamDto): Promise<AssetResponseDto> {
    return this.service.swap(auth, id);
  }
}
