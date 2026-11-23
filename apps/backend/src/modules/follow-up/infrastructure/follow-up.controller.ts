import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsString, IsUUID, Length } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/infrastructure/jwt-auth.guard';
import { Roles, RolesGuard } from '../../auth/infrastructure/roles.guard';
import { FollowUpUseCases } from '../application/follow-up.use-cases';

class MessageDto {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Length(1, 1500) text!: string;
}
class ReadMessagesDto {
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsUUID('4', { each: true })
  messageIds!: string[];
}

@Controller('follow-up')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('DOCTOR', 'PATIENT')
export class FollowUpController {
  constructor(private readonly followUp: FollowUpUseCases) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: AuthenticatedRequest) { return { data: await this.followUp.list(req.user) }; }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async find(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.followUp.find(req.user, id) };
  }

  @Patch(':id/read')
  async read(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() input: ReadMessagesDto) {
    return { data: await this.followUp.read(req.user, id, input.messageIds) };
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async send(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MessageDto) {
    return { data: await this.followUp.send(req.user, id, dto.text) };
  }
}
