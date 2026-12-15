import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { FraudAlertStatus } from '@prisma/client';

export class UpdateFraudAlertStatusDto {
  @ApiProperty({ enum: FraudAlertStatus })
  @IsEnum(FraudAlertStatus)
  status!: FraudAlertStatus;
}
