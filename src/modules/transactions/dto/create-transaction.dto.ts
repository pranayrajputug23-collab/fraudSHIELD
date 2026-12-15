import { Transform, Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min, MaxLength, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TransactionType } from '@prisma/client';

export class CreateTransactionDto {
  @ApiProperty({ example: 1250.5, minimum: 0.01 }) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(9999999999999999) amount!: number;
  @ApiPropertyOptional({ example: 'INR', default: 'INR' }) @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.toUpperCase() : value) @IsString() @Length(3, 3) @Matches(/^[A-Z]{3}$/) currency = 'INR';
  @ApiProperty({ enum: TransactionType }) @IsEnum(TransactionType) transactionType!: TransactionType;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) merchantName?: string;
  @ApiPropertyOptional({ description: 'Existing device UUID when associating a known device' }) @IsOptional() @IsUUID() deviceId?: string;
}
