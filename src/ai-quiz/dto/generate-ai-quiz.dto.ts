import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { QuestionType } from '../../common/types/question-content.type';

export class AiQuizSourceImageDto {
  @IsInt()
  @Min(1)
  @Max(12)
  pageNumber!: number;

  @IsString()
  @MaxLength(250_000)
  @Matches(/^[A-Za-z0-9+/]+={0,2}$/)
  data!: string;
}

export class AiQuizSourcePageDto {
  @IsInt()
  @Min(1)
  @Max(200)
  pageNumber!: number;

  @IsString()
  @MaxLength(50_000)
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150_000)
  @Matches(/^[A-Za-z0-9+/]+={0,2}$/)
  imageData?: string;
}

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

  @IsOptional()
  @IsBoolean()
  autoExtractQuestions?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AiQuizSourceImageDto)
  sourceImages?: AiQuizSourceImageDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AiQuizSourcePageDto)
  sourcePages?: AiQuizSourcePageDto[];
}
