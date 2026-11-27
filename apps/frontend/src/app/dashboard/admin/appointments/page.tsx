import AppointmentBoard from '@/components/appointments/appointment-board';

export default async function AdministrationAgenda({ searchParams }: {
  searchParams: Promise<{ doctorId?: string | string[]; patientId?: string | string[] }>;
}) {
  const { doctorId, patientId } = await searchParams;
  const filter = typeof doctorId === 'string' ? { doctorId } : typeof patientId === 'string' ? { patientId } : undefined;
  return <AppointmentBoard key={filter?.doctorId ?? filter?.patientId ?? 'all'} audience="admin" accountFilter={filter} />;
}
