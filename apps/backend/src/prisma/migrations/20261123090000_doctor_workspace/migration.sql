ALTER TABLE "follow_up_messages" ADD COLUMN "read_at" TIMESTAMPTZ(3);

CREATE TABLE "doctor_alert_receipts" (
    "notification_id" TEXT NOT NULL,
    "doctor_id" TEXT NOT NULL,
    "read_at" TIMESTAMPTZ(3) NOT NULL,
    "notification_created_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "doctor_alert_receipts_pkey" PRIMARY KEY ("notification_id", "doctor_id"),
    CONSTRAINT "doctor_alert_receipts_notification_id_fkey"
        FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "doctor_alert_receipts_doctor_id_fkey"
        FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "doctor_alert_receipts_doctor_id_idx" ON "doctor_alert_receipts"("doctor_id");
ALTER TABLE "doctor_alert_receipts" ENABLE ROW LEVEL SECURITY;
