import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Next, Param, Post, Put, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { NextFunction, Response } from 'express';
import { Endpoint, HistoryBuilder } from 'src/decorators.js';
import type { AuthDto } from 'src/dtos/auth.dto.js';
import {
  FamilyTreeMemberCreateDto,
  FamilyTreeMemberUpdateDto,
  FamilyTreeOwnerUpdateDto,
  FamilyTreeRelationCreateDto,
  FamilyTreeResponseDto,
  FriendCircleCreateDto,
  FriendCircleUpdateDto,
} from 'src/dtos/family-tree.dto.js';
import { ApiTag, Permission } from 'src/enum.js';
import { Auth, Authenticated, FileResponse } from 'src/middleware/auth.guard.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { FamilyTreeService } from 'src/services/family-tree.service.js';
import { sendFile } from 'src/utils/file.js';
import { UUIDParamDto } from 'src/validation.js';

const history = () => new HistoryBuilder().added('v3.5.0').alpha('v3.5.0');

@ApiTags(ApiTag.FamilyTree)
@Controller('family-tree')
export class FamilyTreeController {
  constructor(
    private service: FamilyTreeService,
    private logger: LoggingRepository,
  ) {
    this.logger.setContext(FamilyTreeController.name);
  }

  @Get()
  @Authenticated({ permission: Permission.FamilyTreeRead })
  @Endpoint({
    summary: 'Retrieve the family tree',
    description: 'Retrieve the family tree and circles of friends of the cluster group of the current user.',
    history: history(),
  })
  getFamilyTree(@Auth() auth: AuthDto): Promise<FamilyTreeResponseDto> {
    return this.service.get(auth);
  }

  @Post()
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Create the family tree',
    description: 'Create a family tree for the cluster group of the current user, who becomes its editor.',
    history: history(),
  })
  createFamilyTree(@Auth() auth: AuthDto): Promise<FamilyTreeResponseDto> {
    return this.service.create(auth);
  }

  @Delete()
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Endpoint({
    summary: 'Delete the family tree',
    description: 'Delete the family tree together with all of its members, relations and circles of friends.',
    history: history(),
  })
  deleteFamilyTree(@Auth() auth: AuthDto): Promise<void> {
    return this.service.delete(auth);
  }

  @Put('owner')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Change the family tree editor',
    description: 'Hand over editing of the family tree to another member of the cluster group.',
    history: history(),
  })
  updateFamilyTreeOwner(@Auth() auth: AuthDto, @Body() dto: FamilyTreeOwnerUpdateDto): Promise<FamilyTreeResponseDto> {
    return this.service.updateOwner(auth, dto);
  }

  @Post('claim')
  @HttpCode(HttpStatus.OK)
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Take over the family tree',
    description: 'Become the editor of a family tree whose editor is no longer a member of the cluster group.',
    history: history(),
  })
  claimFamilyTree(@Auth() auth: AuthDto): Promise<FamilyTreeResponseDto> {
    return this.service.claim(auth);
  }

  @Post('members')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Add a family tree member',
    description: 'Add a person, or someone without recognized faces, to the family tree.',
    history: history(),
  })
  createFamilyTreeMember(
    @Auth() auth: AuthDto,
    @Body() dto: FamilyTreeMemberCreateDto,
  ): Promise<FamilyTreeResponseDto> {
    return this.service.createMember(auth, dto);
  }

  @Put('members/:id')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Update a family tree member',
    description: 'Update the details of a family tree member or the person it is linked to.',
    history: history(),
  })
  updateFamilyTreeMember(
    @Auth() auth: AuthDto,
    @Param() { id }: UUIDParamDto,
    @Body() dto: FamilyTreeMemberUpdateDto,
  ): Promise<FamilyTreeResponseDto> {
    return this.service.updateMember(auth, id, dto);
  }

  @Delete('members/:id')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Remove a family tree member',
    description: 'Remove a member and all of their relations from the family tree.',
    history: history(),
  })
  deleteFamilyTreeMember(@Auth() auth: AuthDto, @Param() { id }: UUIDParamDto): Promise<FamilyTreeResponseDto> {
    return this.service.deleteMember(auth, id);
  }

  @Post('relations')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Add a family relation',
    description: 'Relate two family tree members as parent and child, partners or siblings.',
    history: history(),
  })
  createFamilyTreeRelation(
    @Auth() auth: AuthDto,
    @Body() dto: FamilyTreeRelationCreateDto,
  ): Promise<FamilyTreeResponseDto> {
    return this.service.createRelation(auth, dto);
  }

  @Delete('relations/:id')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Remove a family relation',
    description: 'Remove a relation between two family tree members.',
    history: history(),
  })
  deleteFamilyTreeRelation(@Auth() auth: AuthDto, @Param() { id }: UUIDParamDto): Promise<FamilyTreeResponseDto> {
    return this.service.deleteRelation(auth, id);
  }

  @Post('circles')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Create a circle of friends',
    description: 'Create a named group of people who are not part of the family.',
    history: history(),
  })
  createFriendCircle(@Auth() auth: AuthDto, @Body() dto: FriendCircleCreateDto): Promise<FamilyTreeResponseDto> {
    return this.service.createCircle(auth, dto);
  }

  @Put('circles/:id')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Update a circle of friends',
    description: 'Rename a circle of friends or replace the people in it.',
    history: history(),
  })
  updateFriendCircle(
    @Auth() auth: AuthDto,
    @Param() { id }: UUIDParamDto,
    @Body() dto: FriendCircleUpdateDto,
  ): Promise<FamilyTreeResponseDto> {
    return this.service.updateCircle(auth, id, dto);
  }

  @Delete('circles/:id')
  @Authenticated({ permission: Permission.FamilyTreeUpdate })
  @Endpoint({
    summary: 'Delete a circle of friends',
    description: 'Delete a circle of friends. The people in it are not affected.',
    history: history(),
  })
  deleteFriendCircle(@Auth() auth: AuthDto, @Param() { id }: UUIDParamDto): Promise<FamilyTreeResponseDto> {
    return this.service.deleteCircle(auth, id);
  }

  @Get('people/:id/thumbnail')
  @FileResponse()
  @Authenticated({ permission: Permission.FamilyTreeRead })
  @Endpoint({
    summary: 'Get the thumbnail of a family tree person',
    description: 'Retrieve the face thumbnail of a person in the family tree or in a circle of friends.',
    history: history(),
  })
  async getFamilyTreePersonThumbnail(
    @Res() res: Response,
    @Next() next: NextFunction,
    @Auth() auth: AuthDto,
    @Param() { id }: UUIDParamDto,
  ) {
    await sendFile(res, next, () => this.service.getThumbnail(auth, id), this.logger);
  }
}
