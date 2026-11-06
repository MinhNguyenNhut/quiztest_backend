import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { QuestionType } from '../../common/types/question-content.type';

const DEFAULT_QUESTION_TYPES = [
  QuestionType.MULTIPLE_CHOICE,
  QuestionType.TRUE_FALSE,
];

export class GenerateAiQuizDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(2000)
  prompt!: string;

  @IsInt()
  @Min(1)
  @Max(30)
  questionCount!: number;

  @IsIn(['easy', 'medium', 'hard', 'mixed'])
  difficulty!: 'easy' | 'medium' | 'hard' | 'mixed';

  @IsIn(['vi', 'en'])
  language!: 'vi' | 'en';

  @IsOptional()
  @Transform(({ value }) => value ?? DEFAULT_QUESTION_TYPES)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @IsIn(Object.values(QuestionType), { each: true })
  questionTypes: QuestionType[] = DEFAULT_QUESTION_TYPES;

  @IsOptional()
  @IsString()
  @MaxLength(12000)
  sourceMaterial?: string;
}
