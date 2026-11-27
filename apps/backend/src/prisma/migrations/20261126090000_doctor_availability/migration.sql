CREATE TABLE "doctor_working_periods" (
    "doctor_id" TEXT NOT NULL REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "weekday" INTEGER NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    CONSTRAINT "doctor_working_periods_pkey" PRIMARY KEY ("doctor_id", "weekday", "start_minute"),
    CONSTRAINT "doctor_working_periods_valid_interval" CHECK (
        "weekday" BETWEEN 1 AND 7 AND "start_minute" >= 0 AND "end_minute" <= 1440
        AND "start_minute" < "end_minute" AND "start_minute" % 30 = 0 AND "end_minute" % 30 = 0
    )
);

CREATE TABLE "doctor_blocked_dates" (
    "doctor_id" TEXT NOT NULL REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "date" DATE NOT NULL,
    CONSTRAINT "doctor_blocked_dates_pkey" PRIMARY KEY ("doctor_id", "date")
);

ALTER TABLE "doctor_working_periods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "doctor_blocked_dates" ENABLE ROW LEVEL SECURITY;

-- Preserve existing appointments and give existing doctors an editable initial schedule.
INSERT INTO "doctor_working_periods" ("doctor_id", "weekday", "start_minute", "end_minute")
SELECT "doctors"."id", "weekday", 480, 1020
FROM "doctors" CROSS JOIN generate_series(1, 5) AS weekdays("weekday");
