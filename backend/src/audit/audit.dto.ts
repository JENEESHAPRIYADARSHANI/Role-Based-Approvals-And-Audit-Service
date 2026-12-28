import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { RequestState, STATES } from '../common/types';
import { PageQuery } from '../common/validation';

export class AuditQuery extends PageQuery {
  /** Matches the state that the event moved the request INTO. */
  @ApiPropertyOptional({ enum: STATES, description: 'The state the event moved the request into.' })
  @IsOptional() @IsIn(STATES)
  state?: RequestState;
}
