import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNumber, Min, Max, IsOptional, IsIn, IsInt, ValidateIf, IsPositive } from 'class-validator';

export class QuizSettingsDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  showResultsPage!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  showScore!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  showPassFailStatus!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  showCorrectAnswers!: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  showExplanations!: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  allowRetry!: boolean;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(0)
  @Max(999)
  maxAttempts!: number;

  @ApiProperty({ example: false })
  @IsBoolean()
  shuffleQuestions!: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  shuffleOptions!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  allowBackwardNavigation!: boolean;

  @ApiProperty({ example: 70 })
  @IsNumber()
  @Min(0)
  @Max(100)
  passingScorePercentage!: number;

  @ApiProperty({ example: 'percentage', required: false })
  @IsOptional()
  @IsIn(['percentage', 'points'])
  passingScoreType?: 'percentage' | 'points';

  // must be above 0 when the pass mark is in points
  @ApiProperty({ example: 0, required: false })
  @ValidateIf((o) => o.passingScoreType === 'points')
  @IsNumber()
  @IsPositive()
  passingScorePoints?: number;

  @ApiProperty({ example: true })
  @IsBoolean()
  unlimitedTime!: boolean;
}
