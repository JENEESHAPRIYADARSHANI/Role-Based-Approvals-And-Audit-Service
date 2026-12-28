import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsPositive, Max, Min, ValidateIf } from 'class-validator';
import { CATEGORIES, Category, Decision, RequestState, STATES } from '../common/types';
import { IsMeaningfulText, PageQuery, Trim } from '../common/validation';

export class SubmitRequestDto {
  @ApiProperty({ enum: CATEGORIES, example: 'EXPENSE' })
  @IsIn(CATEGORIES)
  category: Category;

  @ApiProperty({ example: 2500, description: 'Up to 10,000 needs one approval; above 10,000 needs two.' })
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() @Max(1_000_000_000)
  amount: number;

  @ApiProperty({ example: 'New keyboard for the support team' })
  @Trim() @IsMeaningfulText()
  reason: string;
}

export class DecideDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'], example: 'APPROVE' })
  @IsIn(['APPROVE', 'REJECT'])
  decision: Decision;

  /** Required for REJECT, optional for APPROVE. Checked whenever it is sent. */
  @ApiPropertyOptional({ example: 'Looks fine', description: 'Required for REJECT, optional for APPROVE.' })
  @Trim()
  @ValidateIf((body) => body.decision === 'REJECT' || body.reason !== undefined)
  @IsMeaningfulText()
  reason?: string;

  /** The version the approver was looking at. An old version gives 409. */
  @ApiProperty({ example: 1, description: 'The request\'s current "version" (from GET /requests/{id}). An old version gives 409.' })
  @IsInt() @Min(1) @Max(2147483647)
  expectedVersion: number;
}

export class RequestQuery extends PageQuery {
  @ApiPropertyOptional({ enum: CATEGORIES })
  @IsOptional() @IsIn(CATEGORIES)
  category?: Category;

  @ApiPropertyOptional({ enum: [1, 2] })
  @IsOptional() @Type(() => Number) @IsIn([1, 2])
  stage?: number;

  @ApiPropertyOptional({ enum: STATES })
  @IsOptional() @IsIn(STATES)
  state?: RequestState;
}
