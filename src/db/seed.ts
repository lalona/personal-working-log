/**
 * Dev-only seed: the owner user (OWNER_EMAIL), the settings row, 2 clients (one with a Jira URL, one without) and about
 * 20 unsent entries over the last 2 weeks. Run with `pnpm db:seed` (add `--reset` to wipe
 * the app tables first). Refuses to run against anything but a local database.
 */
import { closeDb, db } from "./client";
import {
  clients,
  emailLog,
  reportRevisionItems,
  reportRevisions,
  reports,
  settings,
  timeEntries,
} from "./schema";
import { getEnv } from "../env";
import { ensureOwnerUser } from "../server/owner";

const TIME_ZONE = "America/Denver";

function assertLocalDatabase(url: string): void {
  const { hostname } = new URL(url);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
    throw new Error(`Refusing to seed a non-local database (${hostname}). The seed is for development only.`);
  }
}

/** Today's calendar date in the owner's time zone, minus `days`, as yyyy-MM-dd. */
function daysAgo(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10);
}

type SeedEntry = { daysAgo: number; minutes: number; description: string; start?: string; end?: string };

const acmeEntries: SeedEntry[] = [
  { daysAgo: 13, minutes: 120, description: "ACME-101: revisión del flujo de pagos" },
  { daysAgo: 13, minutes: 45, description: "Daily y planeación del sprint" },
  {
    daysAgo: 12,
    minutes: 180,
    description: "ACME-101 corrección de validaciones\nPruebas manuales en staging",
  },
  {
    daysAgo: 11,
    minutes: 75,
    description: "ACME-115 y ACME-116: ajustes de estilos",
    start: "09:00",
    end: "10:08",
  },
  { daysAgo: 10, minutes: 240, description: "ACME-120: integración con el API de envíos" },
  { daysAgo: 9, minutes: 30, description: "Revisión de PR de ACME-120" },
  { daysAgo: 6, minutes: 150, description: "ACME-131 (bug en reportes)", start: "14:00", end: "16:30" },
  { daysAgo: 5, minutes: 60, description: "Reunión con el equipo de producto" },
  { daysAgo: 5, minutes: 90, description: "ACME-131: pruebas y despliegue" },
  { daysAgo: 4, minutes: 210, description: "ACME-140: nuevo tablero de métricas" },
  { daysAgo: 3, minutes: 15, description: "ACME-140 ajuste rápido de copy" },
  { daysAgo: 2, minutes: 120, description: "ACME-142, ACME-143: migración de datos" },
];

const globexEntries: SeedEntry[] = [
  { daysAgo: 13, minutes: 60, description: "Llamada de arranque del proyecto" },
  {
    daysAgo: 11,
    minutes: 165,
    description: "WEB-12: maquetación de la página de inicio",
    start: "10:00",
    end: "12:47",
  },
  { daysAgo: 10, minutes: 90, description: "WEB-13 formulario de contacto" },
  { daysAgo: 8, minutes: 45, description: "Correcciones solicitadas por el cliente" },
  { daysAgo: 6, minutes: 120, description: "WEB-15: optimización de imágenes" },
  { daysAgo: 4, minutes: 30, description: "Revisión de textos" },
  { daysAgo: 3, minutes: 105, description: "WEB-16 y WEB-17: ajustes responsivos" },
  { daysAgo: 1, minutes: 60, description: "Despliegue a producción y verificación" },
];

async function main(): Promise<void> {
  const env = getEnv();
  assertLocalDatabase(env.DATABASE_URL);
  const reset = process.argv.includes("--reset");

  await db.transaction(async (tx) => {
    const existing = await tx.select({ id: clients.id }).from(clients).limit(1);
    if (existing.length > 0 && !reset) {
      throw new Error(
        "The database already has clients. Run `pnpm db:seed --reset` to wipe the app tables first.",
      );
    }
    if (reset) {
      // Children first. Auth tables are left alone.
      for (const table of [
        emailLog,
        reportRevisionItems,
        reportRevisions,
        timeEntries,
        reports,
        clients,
        settings,
      ]) {
        await tx.delete(table);
      }
    }

    await tx
      .insert(settings)
      .values({ id: 1, ownerName: "Dueño de prueba" })
      .onConflictDoNothing({ target: settings.id });

    const [acme, globex] = await tx
      .insert(clients)
      .values([
        {
          name: "Acme Corp",
          reviewerName: "Ana Revisora",
          reviewerEmail: "ana@acme.example",
          rateUsd: "40.00",
          ivaPercent: "16.00",
          emailLanguage: "es",
          jiraBaseUrl: "https://acme.atlassian.net",
        },
        {
          name: "Globex",
          reviewerName: "John Reviewer",
          reviewerEmail: "john@globex.example",
          rateUsd: "35.50",
          ivaPercent: "16.00",
          emailLanguage: "en",
          jiraBaseUrl: null,
        },
      ])
      .returning({ id: clients.id });
    if (!acme || !globex) throw new Error("Client insert returned no rows");

    const toRows = (clientId: string, entries: SeedEntry[]) =>
      entries.map((entry) => ({
        clientId,
        workDate: daysAgo(entry.daysAgo),
        minutes: entry.minutes,
        description: entry.description,
        startTime: entry.start ?? null,
        endTime: entry.end ?? null,
      }));

    await tx
      .insert(timeEntries)
      .values([...toRows(acme.id, acmeEntries), ...toRows(globex.id, globexEntries)]);
  });

  // Outside the transaction: the owner user survives --reset and is created only once.
  await ensureOwnerUser(env.OWNER_EMAIL);

  console.log(
    `Seeded the owner user, settings, 2 clients and ${acmeEntries.length + globexEntries.length} entries${reset ? " (after reset)" : ""}.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
