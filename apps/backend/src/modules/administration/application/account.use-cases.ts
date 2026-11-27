import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PASSWORD_HASHER, type PasswordHasher } from '../../auth/domain/user.repository';
import { ACCOUNT_DIRECTORY, type AccountDirectory, type AccountWrite, type ManagedRole, type ManagedStatus } from '../domain/account-directory';
import type { CreateDoctorDto, CreatePatientDto, UpdateDoctorDto, UpdatePatientDto } from './account.dto';

@Injectable()
export class ManageAccounts {
  constructor(
    @Inject(ACCOUNT_DIRECTORY) private readonly directory: AccountDirectory,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
  ) {}

  list(search = '') { return this.directory.list(search); }

  managedList(role: ManagedRole, search = '', status: ManagedStatus = 'all') {
    return this.directory.managedList(role, search, status);
  }

  async managedDetail(role: ManagedRole, id: string) {
    const detail = await this.directory.managedDetail(role, id, new Date());
    if (!detail) throw new NotFoundException('Cuenta no encontrada.');
    return detail;
  }

  async updatePatient(id: string, input: UpdatePatientDto) {
    this.checkWrite(await this.directory.updatePatient(id, input));
    return this.managedDetail('PATIENT', id);
  }

  async updateDoctor(id: string, input: UpdateDoctorDto) {
    this.checkWrite(await this.directory.updateDoctor(id, input));
    return this.managedDetail('DOCTOR', id);
  }

  async setActive(role: ManagedRole, id: string, active: boolean) {
    this.checkWrite(await this.directory.setActive(role, id, active, new Date()));
    return this.managedDetail(role, id);
  }

  private checkWrite(result: AccountWrite) {
    if (result === 'missing') throw new NotFoundException('Cuenta no encontrada.');
    if (result === 'specialty') throw new BadRequestException('La especialidad seleccionada no existe.');
    if (result === 'appointments') throw new ConflictException('Resuelve las citas pendientes en la agenda antes de desactivar la cuenta.');
  }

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
