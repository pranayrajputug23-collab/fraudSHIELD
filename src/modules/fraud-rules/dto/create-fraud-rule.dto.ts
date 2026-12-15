import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FraudRuleType } from '@prisma/client';
import { SUPPORTED_RISK_RULE_NAMES } from '../../risk-engine/risk-engine.service';

const ruleNames = Object.values(SUPPORTED_RISK_RULE_NAMES);

export class CreateFraudRuleDto {
  @ApiProperty({ enum: ruleNames, example: 'HIGH_TRANSACTION_AMOUNT' })
  @IsString() @IsEnum(Object.fromEntries(ruleNames.map((name) => [name, name])))
  name!: string;

  @ApiProperty({ enum: FraudRuleType })
  @IsEnum(FraudRuleType)
  ruleType!: FraudRuleType;

  @ApiProperty({ example: 10000, minimum: 0.0001 })
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4, allowNaN: false, allowInfinity: false }) @Min(0.0001) @Max(99999999999999)
  threshold!: number;

  @ApiProperty({ example: 30, minimum: 1, maximum: 100 })
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 0 }) @Min(1) @Max(100)
  scoreWeight!: number;

  @ApiPropertyOptional({ example: 'Flag unusually large transaction amounts.' })
  @IsOptional() @IsString() @Transform(({ value }) => typeof value === 'string' ? value.trim() : value) @MinLength(1) @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional() @IsBoolean()
  isActive?: boolean;
}
