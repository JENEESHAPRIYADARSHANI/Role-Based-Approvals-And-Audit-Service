import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Matches, Max, Min, ValidateBy } from 'class-validator';

const MAX_INT = 2147483647; // largest value of a PostgreSQL INTEGER

/** Removes spaces at both ends before validation, so "      " counts as empty. */
export const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** 10 to 500 characters containing at least two real words. */
export function isMeaningfulText(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const text = value.trim();
  const words = text.match(/\p{L}{2,}/gu) ?? [];
  return text.length >= 10 && text.length <= 500 && words.length >= 2;
}

export const IsMeaningfulText = () =>
  ValidateBy({
    name: 'isMeaningfulText',
    validator: {
      validate: isMeaningfulText,
      defaultMessage: () => 'reason must be 10 to 500 characters and contain at least two words',
    },
  });

@Injectable()
export class IdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const id = Number(value);
    if (!/^\d+$/.test(value) || id < 1 || id > MAX_INT) {
      throw new BadRequestException({ statusCode: 400, code: 'VALIDATION_FAILED', message: ['id must be a positive whole number'] });
    }
    return id;
  }
}

export class PageQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize: number = 20;

  /** One calendar day, for example 2026-12-27. */
  @ApiPropertyOptional({ example: '2026-12-27', description: 'One calendar day.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must look like 2026-12-27' })
  @IsDateString({ strict: true }, { message: 'date must be a real calendar date' })
  date?: string;
}
