import { Transform } from 'class-transformer';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import type { AppointmentFilters } from '../domain/appointment.repository';

export class AppointmentTimeDto {
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/, { message: 'La fecha debe incluir hora y zona horaria.' })
  startsAt!: string;
}

export class PatientAppointmentDto extends AppointmentTimeDto {
  @IsUUID('4') doctorId!: string;

  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Length(1, 200) reason!: string;
}

export class CreateAppointmentDto extends PatientAppointmentDto {
  @IsUUID('4') patientId!: string;
}

export class BookingDoctorsQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MaxLength(100) search?: string;
}

export class AvailabilityQueryDto {
  @IsUUID('4') doctorId!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Usa una fecha con formato AAAA-MM-DD.' })
  @IsISO8601({ strict: true }) date!: string;
}

export class AgendaQueryDto extends BookingDoctorsQueryDto implements AppointmentFilters {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) date?: string;

  @IsOptional() @IsIn(['SCHEDULED', 'CANCELLED', 'COMPLETED']) status?: AppointmentFilters['status'];
}
