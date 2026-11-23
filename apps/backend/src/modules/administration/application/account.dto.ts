import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, IsUUID, Length, MaxLength, MinLength } from 'class-validator';

const Trim = () => Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value);

class CreateAccountDto {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(12) @MaxLength(72) password!: string;
  @Trim() @IsString() @Length(1, 100) nombres!: string;
  @Trim() @IsString() @Length(1, 100) apellidos!: string;
}
export class CreatePatientDto extends CreateAccountDto {
  @Trim() @IsString() @Length(3, 32) numeroDocumento!: string;
  @IsOptional() @Trim() @IsString() @Length(1, 30) telefono?: string;
}
export class CreateDoctorDto extends CreateAccountDto {
  @Trim() @IsString() @Length(2, 40) registroProfesional!: string;
  @IsUUID('4') specialtyId!: string;
}
export class DirectoryQueryDto {
  @IsOptional() @Trim() @IsString() @MaxLength(100) search?: string;
}
