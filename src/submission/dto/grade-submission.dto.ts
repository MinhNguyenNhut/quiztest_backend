import {
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class GradeSubmissionDto {
  @IsString()
  questionId!: string;

  @IsNumber()
  @Min(0)
  score!: number;

  @IsOptional()
  @IsString()
  feedback?: string;
}
