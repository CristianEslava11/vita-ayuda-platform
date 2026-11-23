import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PASSWORD_HASHER, type PasswordHasher } from '../../auth/domain/user.repository';
import { ACCOUNT_DIRECTORY, type AccountDirectory } from '../domain/account-directory';
import type { CreateDoctorDto, CreatePatientDto } from './account.dto';

@Injectable()
export class ManageAccounts {
  constructor(
    @Inject(ACCOUNT_DIRECTORY) private readonly directory: AccountDirectory,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
  ) {}

  list(search = '') { return this.directory.list(search); }

  async createPatient({ password, ...profile }: CreatePatientDto) {
    return this.directory.createPatient(profile, await this.hashPassword(password));
  }

  async createDoctor({ password, ...profile }: CreateDoctorDto) {
    const doctor = await this.directory.createDoctor(profile, await this.hashPassword(password));
    if (!doctor) throw new BadRequestException('La especialidad seleccionada no existe.');
    return doctor;
  }

  private hashPassword(password: string) {
    if (!password.trim() || Buffer.byteLength(password, 'utf8') > 72) {
      throw new BadRequestException('La contraseña no puede estar en blanco ni superar 72 bytes.');
    }
    return this.passwords.hash(password);
  }
}
