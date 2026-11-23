import { Encounter } from '@/components/appointments/care-workspace';

export default async function EncounterPage({ params }: { params: Promise<{ id: string }> }) {
  return <Encounter appointmentId={(await params).id} />;
}
