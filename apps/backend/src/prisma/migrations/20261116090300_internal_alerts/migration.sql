-- CreateEnum
CREATE TYPE "AlertOperator" AS ENUM ('ABOVE', 'BELOW');

-- CreateTable
CREATE TABLE "alert_rules" (
    "id" TEXT NOT NULL,
    "disease_id" TEXT NOT NULL,
    "vital_sign_type_id" TEXT NOT NULL,
    "operator" "AlertOperator" NOT NULL,
    "threshold" DECIMAL(10,2) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alert_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "reading_id" TEXT NOT NULL,
    "rule_id" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMP(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "alert_rules_disease_id_vital_sign_type_id_operator_key" ON "alert_rules"("disease_id", "vital_sign_type_id", "operator");

-- CreateIndex
CREATE INDEX "notifications_rule_id_idx" ON "notifications"("rule_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_reading_id_rule_id_key" ON "notifications"("reading_id", "rule_id");

-- AddForeignKey
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_disease_id_fkey" FOREIGN KEY ("disease_id") REFERENCES "diseases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_vital_sign_type_id_fkey" FOREIGN KEY ("vital_sign_type_id") REFERENCES "vital_sign_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_reading_id_fkey" FOREIGN KEY ("reading_id") REFERENCES "vital_signs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "alert_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "alert_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
