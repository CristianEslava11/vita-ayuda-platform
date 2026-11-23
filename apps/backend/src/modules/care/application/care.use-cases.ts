import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CARE_REPOSITORY, type CareRepository, type NoteInput } from '../domain/care.repository';

@Injectable()
export class CareUseCases {
  constructor(@Inject(CARE_REPOSITORY) private readonly care: CareRepository) {}

  doctorPatients(doctorUserId: string) { return this.care.doctorPatients(doctorUserId, new Date()); }

  async doctorPatient(id: string, doctorUserId: string) {
    const patient = await this.care.doctorPatient(id, doctorUserId, new Date());
    if (!patient) throw new NotFoundException('Paciente no disponible para esta cuenta.');
    return patient;
  }

  async context(appointmentId: string, doctorUserId: string) {
    const context = await this.care.context(appointmentId, doctorUserId, new Date());
    if (!context) throw new NotFoundException('La cita no está disponible para esta cuenta.');
    return context;
  }

  async complete(appointmentId: string, doctorUserId: string, input: NoteInput) {
    switch (await this.care.complete(appointmentId, doctorUserId, input, new Date())) {
      case 'not-found': throw new NotFoundException('Cita no encontrada.');
      case 'closed': throw new ConflictException('Inicia la cita antes de guardar la atención. Puedes completarla durante las dos horas siguientes al inicio.');
      case 'unknown-disease': throw new BadRequestException('Selecciona condiciones del catálogo disponible.');
      case 'condition-required': throw new BadRequestException('Selecciona al menos una condición crónica confirmada para habilitar el monitoreo.');
      case 'completed': return { completed: true as const };
    }
  }

  async start(appointmentId: string, doctorUserId: string) {
    switch (await this.care.start(appointmentId, doctorUserId, new Date())) {
      case 'not-found': throw new NotFoundException('Cita no encontrada.');
      case 'closed': throw new ConflictException('Esta cita ya no se puede iniciar.');
      case 'started': return this.context(appointmentId, doctorUserId);
    }
  }

  patientHistory(patientUserId: string) { return this.care.patientHistory(patientUserId); }
}
