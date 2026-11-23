import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsString, IsUUID, Length, ValidateNested } from 'class-validator';

const Trim = () => Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value);

class TreatmentDto {
  @Trim() @IsString() @Length(1, 120) medication!: string;
  @Trim() @IsString() @Length(1, 600) instructions!: string;
}

export class ClinicalNoteDto {
  @Trim() @IsString() @Length(1, 3000) summary!: string;
  @Trim() @IsString() @Length(1, 3000) diagnosis!: string;
  @Trim() @IsString() @Length(1, 3000) plan!: string;
  @IsArray() @ArrayMaxSize(3) @ArrayUnique() @IsUUID('4', { each: true }) diseaseIds!: string[];
  @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => TreatmentDto) treatments!: TreatmentDto[];
}
