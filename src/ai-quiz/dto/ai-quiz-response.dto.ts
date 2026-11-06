import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Difficulty } from '../../common/types/difficulty.type';
import {
  QuestionType,
} from '../../common/types/question-content.type';

export class AiQuizBlankDto {
  @IsString()
  id!: string;

  @IsString()
  label!: string;

  @IsString()
  correctAnswer!: string;
}

export class AiQuizRichTextDto {
  @IsString()
  html!: string;

  @IsString()
  text!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AiQuizBlankDto)
  blanks?: AiQuizBlankDto[];
}

export class AiQuizOptionDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  text!: string;

  @IsBoolean()
  isCorrect!: boolean;

  @IsOptional()
  @IsNumber()
  order?: number;
}

export class AiQuizMatchingPairDto {
  @IsString()
  id!: string;

  @IsString()
  left!: string;

  @IsString()
  right!: string;
}

export class AiQuizQuestionDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsEnum(QuestionType)
  type!: QuestionType;

  @IsString()
  title!: string;

  @ValidateNested()
  @Type(() => AiQuizRichTextDto)
  @IsDefined()
  content!: AiQuizRichTextDto;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(1)
  points!: number;

  @IsEnum(Difficulty)
  difficulty!: Difficulty;

  @IsArray()
  @IsString({ each: true })
  tags!: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AiQuizOptionDto)
  options!: AiQuizOptionDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => AiQuizRichTextDto)
  explanation?: AiQuizRichTextDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AiQuizBlankDto)
  blanks?: AiQuizBlankDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AiQuizMatchingPairDto)
  matchingPairs?: AiQuizMatchingPairDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => AiQuizRichTextDto)
  passage?: AiQuizRichTextDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AiQuizQuestionDto)
  childQuestions?: AiQuizQuestionDto[];

  @IsOptional()
  @IsString()
  expectedAnswer?: string;

  @IsOptional()
  @IsBoolean()
  caseSensitive?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => AiQuizRichTextDto)
  rubric?: AiQuizRichTextDto;

  @IsOptional()
  @IsString()
  scoringGuide?: string;
}

export class AiQuizResponseDto {
  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsNumber()
  @Min(0)
  estimatedTime!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AiQuizQuestionDto)
  questions!: AiQuizQuestionDto[];
}
