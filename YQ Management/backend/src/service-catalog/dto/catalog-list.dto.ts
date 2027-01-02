import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ReorderCatalogItemsDto {
  @IsArray()
  @ArrayMaxSize(10_000)
  @IsString({ each: true })
  itemIds!: string[];
}

/** A row of a pasted list. The service fills in what is missing. */
export class ImportCatalogItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50_000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  category?: string;

  // The service reads a number out of these, whatever they are written as.
  @IsOptional()
  unitPrice?: unknown;

  @IsOptional()
  price?: unknown;

  @IsOptional()
  maxQty?: unknown;

  @IsOptional()
  taxRate?: unknown;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5_000_000)
  imageUrl?: string;

  /** Anything but `false` means it can be ordered. */
  @IsOptional()
  isAvailable?: unknown;
}

export class ImportCatalogItemsDto {
  @IsOptional()
  @IsArray({ message: 'Items array cannot be empty' })
  @ArrayMaxSize(10_000)
  @ValidateNested({ each: true })
  @Type(() => ImportCatalogItemDto)
  items!: ImportCatalogItemDto[];
}
