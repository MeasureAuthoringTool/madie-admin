import type {
  CodeSystem,
  FailedCodeSystem,
  FailedCodeSystemRun,
  TerminologyServiceApi,
} from "@madie/madie-util";

// Job runs covered by the Failed Code System Report (one worksheet per run).
export const FAILED_CODE_SYSTEM_REPORT_RUNS = 4;

const NO_FAILED_CODE_SYSTEMS = "No Failed or Skipped Code Systems";
const NO_JOB_RUNS = "No Code System Update Job Runs";
const NO_JOB_RUNS_SHEET = "No Job Runs";
const UNKNOWN_RUN_DATE = "Unknown Run Date";
// Keyed by the status recorded on the job run, so an unrecognised status is
// shown as-is rather than silently dropped.
const STATUS_LABELS: Record<string, string> = {
  FAILED: "Failed",
  SKIPPED: "Skipped",
};
const XLSX_MEDIA_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// prettier-ignore
export const generateMissingVsacVersionReport = async (
  terminologyServiceApi: Pick<
    TerminologyServiceApi,
    "getCodeSystems"
  >,
  signal: AbortSignal
): Promise<Blob> => {
  const { Workbook } = await import("exceljs");
  signal.throwIfAborted();
  const workbook = new Workbook();
  const worksheet = workbook.addWorksheet("Missing VSAC Version");
  worksheet.columns = [
    { header: "Title", key: "title", width: 35 },
    { header: "Name", key: "name", width: 35 },
    { header: "FHIR Version", key: "fhirVersion", width: 18 },
    { header: "VSAC Version", key: "vsacVersion", width: 18 },
    { header: "Full URL", key: "fullUrl", width: 70 },
    { header: "OID", key: "oid", width: 40 },
    { header: "Last Updated (UTC Time)", key: "lastUpdated", width: 30 },
    { header: "Latest Version?", key: "isLatestVersion", width: 18 },
  ];
  worksheet.getRow(1).font = { bold: true, color: { argb: "FF17365D" } };
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = "A1:H1";

  let page = 0;
  let totalPages: number;
  do {
    const response = await terminologyServiceApi.getCodeSystems(
      page,
      100,
      "title,false",
      "",
      ""
    );
    signal.throwIfAborted();

    response.content
      .filter((codeSystem: CodeSystem) => {
        const oid = codeSystem.oid?.trim();
        // Older API responses express VSAC membership only through the OID.
        return (
          !codeSystem.version?.vsacVersion?.trim() &&
          codeSystem.isInVsac !== false &&
          !!oid &&
          !oid
            .replace(/[^a-z0-9]/gi, "")
            .toUpperCase()
            .includes("NOTINVSAC")
        );
      })
      .forEach((codeSystem) => {
        worksheet.addRow({
          title: codeSystem.title ?? "",
          name: codeSystem.name,
          fhirVersion: codeSystem.version?.fhirVersion ?? "",
          vsacVersion: "",
          fullUrl: codeSystem.fullUrl,
          oid: codeSystem.oid,
          lastUpdated: codeSystem.lastUpdated
            ? new Date(codeSystem.lastUpdated).toISOString()
            : "",
          isLatestVersion: codeSystem.isLatestVersion ? "Yes" : "No",
        });
      });

    totalPages = response.totalPages;
    page += 1;
  } while (page < totalPages);

  const buffer = await workbook.xlsx.writeBuffer();
  signal.throwIfAborted();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
};

// Excel-compatible worksheet name for a run: "2026-11-10 02-00-00" (UTC).
// Worksheet names cannot contain : \ / ? * [ ], so the time is dash separated.
const worksheetNameFor = (startedAt?: string): string => {
  if (!startedAt) {
    return UNKNOWN_RUN_DATE;
  }
  const runDate = new Date(startedAt);
  if (Number.isNaN(runDate.getTime())) {
    return UNKNOWN_RUN_DATE;
  }
  const [date, time] = runDate.toISOString().split("T");
  return `${date} ${time.slice(0, 8).replace(/:/g, "-")}`;
};

// Two runs can share a name (same second, or both undated), and Excel rejects
// duplicate worksheet names, so later ones are numbered.
const uniqueWorksheetName = (name: string, taken: Set<string>): string => {
  let unique = name;
  let suffix = 2;
  while (taken.has(unique)) {
    unique = `${name} (${suffix})`;
    suffix += 1;
  }
  taken.add(unique);
  return unique;
};

const statusLabel = (status: FailedCodeSystem["status"]): string =>
  STATUS_LABELS[status] ?? status ?? "";

/**
 * Failed Code System Report: one worksheet per recent code system update job
 * run, newest run first, listing every code system that failed or was skipped
 * during that run.
 */
export const generateFailedCodeSystemReport = async (
  terminologyServiceApi: Pick<TerminologyServiceApi, "getFailedCodeSystemRuns">,
  signal: AbortSignal,
  numberOfRuns: number = FAILED_CODE_SYSTEM_REPORT_RUNS
): Promise<Blob> => {
  const { Workbook } = await import("exceljs");
  signal.throwIfAborted();

  const runs = await terminologyServiceApi.getFailedCodeSystemRuns(
    numberOfRuns,
    signal
  );
  signal.throwIfAborted();

  const workbook = new Workbook();
  if (!runs.length) {
    // A workbook needs at least one worksheet to be a readable .xlsx.
    workbook.addWorksheet(NO_JOB_RUNS_SHEET).getCell("A1").value = NO_JOB_RUNS;
  } else {
    const takenNames = new Set<string>();
    // The service returns the newest run first; sort defensively so the
    // worksheet order does not depend on the response order.
    [...runs]
      .sort((a, b) => runTime(b) - runTime(a))
      .forEach((run) => addRunWorksheet(workbook, run, takenNames));
  }

  const buffer = await workbook.xlsx.writeBuffer();
  signal.throwIfAborted();
  return new Blob([buffer], { type: XLSX_MEDIA_TYPE });
};

// Undated runs sort last.
const runTime = (run: FailedCodeSystemRun): number => {
  const startedAt = run.startedAt ? new Date(run.startedAt).getTime() : NaN;
  return Number.isNaN(startedAt) ? -Infinity : startedAt;
};

const addRunWorksheet = (
  workbook: import("exceljs").Workbook,
  run: FailedCodeSystemRun,
  takenNames: Set<string>
): void => {
  const worksheet = workbook.addWorksheet(
    uniqueWorksheetName(worksheetNameFor(run.startedAt), takenNames)
  );
  worksheet.columns = [
    { header: "Code System URL", key: "fullUrl", width: 70 },
    { header: "Code System Version", key: "version", width: 22 },
    { header: "Status", key: "status", width: 12 },
    { header: "Error Message", key: "message", width: 80 },
  ];
  worksheet.getRow(1).font = { bold: true, color: { argb: "FF17365D" } };
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = "A1:D1";

  const codeSystems = run.codeSystems ?? [];
  if (!codeSystems.length) {
    worksheet.addRow({ fullUrl: NO_FAILED_CODE_SYSTEMS });
    worksheet.mergeCells("A2:D2");
    return;
  }

  codeSystems.forEach((codeSystem) => {
    worksheet.addRow({
      fullUrl: codeSystem.fullUrl ?? "",
      version: codeSystem.version ?? "",
      status: statusLabel(codeSystem.status),
      message: codeSystem.message ?? "",
    });
  });
};
