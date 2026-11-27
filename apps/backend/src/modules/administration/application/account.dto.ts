import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength, MinLength } from 'class-validator';
import { MANAGED_ROLES, type ManagedRole, type ManagedStatus } from '../domain/account-directory';

const Trim = () => Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value);

class ProfileDto {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail() @MaxLength(254) email!: string;
  @Trim() @IsString() @Length(1, 100) nombres!: string;
  @Trim() @IsString() @Length(1, 100) apellidos!: string;
}
class CreateAccountDto extends ProfileDto {
  @IsString() @MinLength(12) @MaxLength(72) password!: string;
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
export class ManagedAccountsQueryDto extends DirectoryQueryDto {
  @IsEnum(MANAGED_ROLES) role!: ManagedRole;
  @IsOptional() @IsIn(['all', 'active', 'inactive']) status?: ManagedStatus;
}
export class UpdatePatientDto extends ProfileDto {
  @IsOptional() @Trim() @IsString() @Length(3, 32) numeroDocumento?: string | null;
  @IsOptional() @Trim() @IsString() @Length(1, 30) telefono?: string | null;
}
export class UpdateDoctorDto extends ProfileDto {
  @Trim() @IsString() @Length(2, 40) registroProfesional!: string;
  @IsUUID('4') specialtyId!: string;
}
export class UpdateAccountStatusDto {
  @IsBoolean() active!: boolean;
}
