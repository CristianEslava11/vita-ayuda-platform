import DoctorScheduleView from '@/components/appointments/doctor-schedule';

export default async function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DoctorScheduleView key={id} id={id} />;
}
