import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ALERTS_REPOSITORY, type AlertsRepository, type RuleInput } from '../domain/alerts.repository';

@Injectable()
export class AlertsUseCases {
  constructor(@Inject(ALERTS_REPOSITORY) private readonly alerts: AlertsRepository, private readonly config: ConfigService) {}

  async configuration() {
    return { ...await this.alerts.configuration(), enabled: this.config.get<string>('INTERNAL_ALERTS_ENABLED') === 'true' };
  }
  async create(input: RuleInput) {
    const rule = await this.alerts.create(input);
    if (!rule) throw new BadRequestException('Selecciona una condición, una medición y un umbral válido para el campo.');
    return rule;
  }
  async setActive(id: string, active: boolean) {
    if (!await this.alerts.setActive(id, active)) throw new NotFoundException('Regla no encontrada.');
    return { active };
  }
  list(patientUserId: string) { return this.alerts.list(patientUserId); }
  doctorList(doctorUserId: string) { return this.alerts.doctorList(doctorUserId, new Date()); }
  async doctorRead(ids: string[], doctorUserId: string) {
    if (!await this.alerts.doctorRead(ids, doctorUserId, new Date())) throw new NotFoundException('Algún aviso ya no está disponible.');
    return { read: true as const };
  }
  async read(id: string, patientUserId: string) {
    if (!await this.alerts.read(id, patientUserId, new Date())) throw new NotFoundException('Aviso no encontrado.');
    return { read: true };
  }
}
