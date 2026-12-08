-- CreateTable
CREATE TABLE "EnrollmentCounter" (
    "period" TEXT NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EnrollmentCounter_pkey" PRIMARY KEY ("period")
);

-- Siembra: por cada mes (hora de Bolivia, UTC-4) con inscripciones ya
-- registradas, el contador parte de la cantidad existente, de modo que
-- las nuevas continúan la numeración del mes sin chocar con las anteriores.
-- Las inscripciones por sesión (1 día de duración) cuentan aparte, con la
-- clave "S" + AAAAMM; el resto usa la clave AAAAMM.
INSERT INTO "EnrollmentCounter" ("period", "last")
SELECT period, COUNT(*)::int
FROM (
    SELECT
        CASE WHEN COALESCE(s."durationDays", p."durationDays") = 1 THEN 'S' ELSE '' END
        || to_char(cs."createdAt" - interval '4 hours', 'YYYYMM') AS period
    FROM "ClientService" cs
    LEFT JOIN "Service" s ON s."id" = cs."serviceId"
    LEFT JOIN "Promotion" p ON p."id" = cs."promotionId"
) t
GROUP BY period;
