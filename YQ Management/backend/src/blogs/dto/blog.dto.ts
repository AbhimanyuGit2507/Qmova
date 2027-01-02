import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateBlogDto {
  @IsString()
  @MaxLength(500)
  title!: string;

  /** Left out or empty: made from the title. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  excerpt?: string | null;

  /** Can hold pictures inside the text. */
  @IsString()
  @MaxLength(10_000_000)
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5_000_000)
  coverImage?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  authorName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  seoTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  seoDescription?: string | null;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  /** Only read when a post is changed; a new post gets the time of now. */
  @IsOptional()
  @IsDateString()
  publishedAt?: string | null;
}

export class UpdateBlogDto extends PartialType(CreateBlogDto) {}
