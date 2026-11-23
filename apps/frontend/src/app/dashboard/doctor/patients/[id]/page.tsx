import { DoctorPatientRecord } from '@/components/appointments/doctor-workspace';

export default async function DoctorPatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DoctorPatientRecord id={id} />;
}
