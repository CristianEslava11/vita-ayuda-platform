CREATE TYPE "AppointmentStatus" AS ENUM ('SCHEDULED', 'CANCELLED');

CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "doctor_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "appointments_slot_check" CHECK (mod(extract(epoch FROM "starts_at"), 1800) = 0)
);

CREATE INDEX "appointments_patient_id_starts_at_idx" ON "appointments"("patient_id", "starts_at");
CREATE INDEX "appointments_doctor_id_starts_at_idx" ON "appointments"("doctor_id", "starts_at");
CREATE INDEX "appointments_starts_at_idx" ON "appointments"("starts_at");
-- With fixed 30-minute slots, equal start times are the only possible overlaps.
CREATE UNIQUE INDEX "appointments_doctor_active_slot" ON "appointments"("doctor_id", "starts_at") WHERE "status" = 'SCHEDULED';
CREATE UNIQUE INDEX "appointments_patient_active_slot" ON "appointments"("patient_id", "starts_at") WHERE "status" = 'SCHEDULED';

ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ENABLE ROW LEVEL SECURITY;
