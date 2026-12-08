import { Workbook } from "exceljs";
import type { CodeSystem, FailedCodeSystemRun } from "@madie/madie-util";
import {
  FAILED_CODE_SYSTEM_REPORT_RUNS,
  generateFailedCodeSystemReport,
  generateMissingVsacVersionReport,
} from "./codeSystemReport";

const codeSystem = (overrides: Partial<CodeSystem> = {}): CodeSystem => ({
  id: "cs-1",
  title: "ActCode",
  name: "ActCode",
  version: { fhirVersion: "9.0.0" },
  fullUrl: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
  oid: "urn:oid:2.16.840.1.113883.5.4",
  lastUpdated: "2026-09-03T12:56:29-07:00",
  isLatestVersion: true,
  isInVsac: true,
  ...overrides,
});

const readWorkbook = async (blob: Blob): Promise<Workbook> => {
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  const workbook = new Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
};

describe("generateMissingVsacVersionReport", () => {
  const getCodeSystems = jest.fn();
  let controller: AbortController;

  beforeEach(() => {
    getCodeSystems.mockReset();
    controller = new AbortController();
  });

  it("exports eligible records from every page with exactly eight columns and UTC dates", async () => {
    getCodeSystems
      .mockResolvedValueOnce({
        content: [
          codeSystem(),
          codeSystem({
            version: { fhirVersion: "9.0.0", vsacVersion: "2026" },
          }),
          codeSystem({ isInVsac: false }),
        ],
        totalPages: 3,
      })
      .mockResolvedValueOnce({
        content: [
          codeSystem({
            id: "cs-2",
            version: { fhirVersion: "8.0.0", vsacVersion: " \t " },
            isLatestVersion: false,
            lastUpdated: "2026-09-04T01:00:00+05:30",
          }),
        ],
        totalPages: 3,
      })
      .mockResolvedValueOnce({
        content: [
          codeSystem({
            id: "cs-3",
            isInVsac: undefined,
            version: { fhirVersion: "7.0.0", vsacVersion: null },
          }),
        ],
        totalPages: 3,
      });

    const blob = await generateMissingVsacVersionReport(
      { getCodeSystems },
      controller.signal
    );
    expect(blob.type).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    expect(getCodeSystems.mock.calls).toEqual([
      [0, 100, "title,false", "", ""],
      [1, 100, "title,false", "", ""],
      [2, 100, "title,false", "", ""],
    ]);

    const workbook = await readWorkbook(blob);
    const sheet = workbook.worksheets[0];
    expect(sheet.columnCount).toBe(8);
    expect(sheet.rowCount).toBe(4);
    expect(sheet.getRow(1).values).toEqual([
      undefined,
      "Title",
      "Name",
      "FHIR Version",
      "VSAC Version",
      "Full URL",
      "OID",
      "Last Updated (UTC Time)",
      "Latest Version?",
    ]);
    expect(sheet.getRow(2).values).toEqual([
      undefined,
      "ActCode",
      "ActCode",
      "9.0.0",
      "",
      "http://terminology.hl7.org/CodeSystem/v3-ActCode",
      "urn:oid:2.16.840.1.113883.5.4",
      "2026-09-03T19:56:29.000Z",
      "Yes",
    ]);
    expect(sheet.getCell("C3").value).toBe("8.0.0");
    expect(sheet.getCell("G3").value).toBe("2026-09-03T19:30:00.000Z");
    expect(sheet.getCell("H3").value).toBe("No");
    expect(sheet.getCell("C4").value).toBe("7.0.0");
    expect(sheet.getCell("A1").font.bold).toBe(true);
    expect(sheet.autoFilter).toBe("A1:H1");
    expect(sheet.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
  });

  it.each([
    "NOT.IN.VSAC",
    "not.in.vsac",
    "Not In Vsac",
    "NOT_IN_VSAC",
    "urn:oid:NOT-IN-VSAC",
    "NOTINVSAC",
    "",
    "   ",
    undefined,
  ])("excludes non-VSAC or missing OIDs: %s", async (oid) => {
    getCodeSystems.mockResolvedValue({
      content: [codeSystem({ oid })],
      totalPages: 1,
    });

    const blob = await generateMissingVsacVersionReport(
      { getCodeSystems },
      controller.signal
    );
    const workbook = await readWorkbook(blob);
    expect(workbook.worksheets[0].rowCount).toBe(1);
  });

  it("creates a header-only workbook when there are no code systems", async () => {
    getCodeSystems.mockResolvedValue({ content: [], totalPages: 0 });

    const blob = await generateMissingVsacVersionReport(
      { getCodeSystems },
      controller.signal
    );
    const workbook = await readWorkbook(blob);
    expect(workbook.worksheets[0].rowCount).toBe(1);
    expect(getCodeSystems).toHaveBeenCalledTimes(1);
  });

  it("leaves unavailable optional fields blank", async () => {
    getCodeSystems.mockResolvedValue({
      content: [codeSystem({ title: undefined, lastUpdated: undefined })],
      totalPages: 1,
    });

    const blob = await generateMissingVsacVersionReport(
      { getCodeSystems },
      controller.signal
    );
    const workbook = await readWorkbook(blob);
    expect(workbook.worksheets[0].getCell("A2").value).toBe("");
    expect(workbook.worksheets[0].getCell("G2").value).toBe("");
  });

  it("rejects a failed later page rather than exporting a partial report", async () => {
    getCodeSystems
      .mockResolvedValueOnce({ content: [codeSystem()], totalPages: 2 })
      .mockRejectedValueOnce(new Error("Unable to load code systems"));

    await expect(
      generateMissingVsacVersionReport({ getCodeSystems }, controller.signal)
    ).rejects.toThrow("Unable to load code systems");
  });

  it("rejects invalid dates rather than exporting an incorrect timestamp", async () => {
    getCodeSystems.mockResolvedValue({
      content: [codeSystem({ lastUpdated: "invalid" })],
      totalPages: 1,
    });

    await expect(
      generateMissingVsacVersionReport({ getCodeSystems }, controller.signal)
    ).rejects.toThrow("Invalid time value");
  });

  it("does not fetch data if the export is already aborted", async () => {
    controller.abort();

    await expect(
      generateMissingVsacVersionReport({ getCodeSystems }, controller.signal)
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(getCodeSystems).not.toHaveBeenCalled();
  });

  it("stops fetching subsequent pages when the export is aborted", async () => {
    getCodeSystems.mockImplementationOnce(async () => {
      controller.abort();
      return { content: [codeSystem()], totalPages: 2 };
    });

    await expect(
      generateMissingVsacVersionReport({ getCodeSystems }, controller.signal)
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(getCodeSystems).toHaveBeenCalledTimes(1);
  });
});

describe("generateFailedCodeSystemReport", () => {
  const getFailedCodeSystemRuns = jest.fn();
  let controller: AbortController;

  const run = (overrides: Partial<FailedCodeSystemRun> = {}) =>
    ({
      jobId: "job-1",
      startedAt: "2026-11-10T02:00:00Z",
      completedAt: "2026-11-10T02:05:00Z",
      status: "COMPLETED_WITH_FAILURES",
      codeSystems: [],
      ...overrides,
    } as FailedCodeSystemRun);

  beforeEach(() => {
    getFailedCodeSystemRuns.mockReset();
    controller = new AbortController();
  });

  const generate = (numberOfRuns?: number) =>
    numberOfRuns === undefined
      ? generateFailedCodeSystemReport(
          { getFailedCodeSystemRuns },
          controller.signal
        )
      : generateFailedCodeSystemReport(
          { getFailedCodeSystemRuns },
          controller.signal,
          numberOfRuns
        );

  it("builds one worksheet per run, newest first, with the four report columns", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([
      run({
        jobId: "older",
        startedAt: "2026-11-09T02:00:00Z",
        codeSystems: [
          {
            fullUrl: "http://loinc.org",
            version: "2.78",
            status: "FAILED",
            message: "VSAC unavailable",
          } as never,
        ],
      }),
      run({
        jobId: "newer",
        startedAt: "2026-11-10T02:00:00Z",
        codeSystems: [
          {
            fullUrl: "http://snomed.info/sct",
            version: "2026",
            status: "FAILED",
            message: "Mongo write failed",
          } as never,
          {
            fullUrl: "http://example.org/cs",
            version: "1.0",
            status: "SKIPPED",
            message: "missing version",
          } as never,
        ],
      }),
    ]);

    const blob = await generate();

    expect(blob.type).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    expect(getFailedCodeSystemRuns).toHaveBeenCalledWith(
      FAILED_CODE_SYSTEM_REPORT_RUNS,
      controller.signal
    );

    const workbook = await readWorkbook(blob);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "2026-11-10 02-00-00",
      "2026-11-09 02-00-00",
    ]);

    const newest = workbook.worksheets[0];
    expect(newest.columnCount).toBe(4);
    expect(newest.rowCount).toBe(3);
    expect(newest.getRow(1).values).toEqual([
      undefined,
      "Code System URL",
      "Code System Version",
      "Status",
      "Error Message",
    ]);
    expect(newest.getRow(2).values).toEqual([
      undefined,
      "http://snomed.info/sct",
      "2026",
      "Failed",
      "Mongo write failed",
    ]);
    expect(newest.getRow(3).values).toEqual([
      undefined,
      "http://example.org/cs",
      "1.0",
      "Skipped",
      "missing version",
    ]);
    expect(newest.getCell("A1").font.bold).toBe(true);
    expect(newest.autoFilter).toBe("A1:D1");
    expect(newest.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });

    const oldest = workbook.worksheets[1];
    expect(oldest.getRow(2).values).toEqual([
      undefined,
      "http://loinc.org",
      "2.78",
      "Failed",
      "VSAC unavailable",
    ]);
  });

  it("keeps a worksheet for a run with no failed or skipped code systems", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([
      run({ status: "COMPLETED", codeSystems: [] }),
    ]);

    const workbook = await readWorkbook(await generate());
    const sheet = workbook.worksheets[0];

    expect(workbook.worksheets).toHaveLength(1);
    expect(sheet.name).toBe("2026-11-10 02-00-00");
    expect(sheet.rowCount).toBe(2);
    expect(sheet.getCell("A2").value).toBe("No Failed or Skipped Code Systems");
    expect(sheet.getCell("A2").isMerged).toBe(true);
  });

  it("includes a worksheet for every run when fewer than four runs exist", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([
      run({ jobId: "job-1", startedAt: "2026-11-10T02:00:00Z" }),
      run({ jobId: "job-2", startedAt: "2026-11-09T02:00:00Z" }),
    ]);

    const workbook = await readWorkbook(await generate());

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "2026-11-10 02-00-00",
      "2026-11-09 02-00-00",
    ]);
  });

  it("requests the configured number of runs", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([run()]);

    await generate(6);

    expect(getFailedCodeSystemRuns).toHaveBeenCalledWith(6, controller.signal);
  });

  it("produces a readable workbook when no job run exists", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([]);

    const workbook = await readWorkbook(await generate());

    expect(workbook.worksheets).toHaveLength(1);
    expect(workbook.worksheets[0].name).toBe("No Job Runs");
    expect(workbook.worksheets[0].getCell("A1").value).toBe(
      "No Code System Update Job Runs"
    );
  });

  it("numbers worksheets for runs that would share a name", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([
      run({ jobId: "job-1", startedAt: "2026-11-10T02:00:00.100Z" }),
      run({ jobId: "job-2", startedAt: "2026-11-10T02:00:00.900Z" }),
    ]);

    const workbook = await readWorkbook(await generate());

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "2026-11-10 02-00-00",
      "2026-11-10 02-00-00 (2)",
    ]);
  });

  it.each([undefined, "", "not a date"])(
    "names the worksheet Unknown Run Date and sorts it last when startedAt is %s",
    async (startedAt) => {
      getFailedCodeSystemRuns.mockResolvedValue([
        run({ jobId: "undated", startedAt: startedAt as never }),
        run({ jobId: "dated", startedAt: "2026-11-09T02:00:00Z" }),
      ]);

      const workbook = await readWorkbook(await generate());

      expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
        "2026-11-09 02-00-00",
        "Unknown Run Date",
      ]);
    }
  );

  it("leaves unavailable code system fields blank and shows an unmapped status as-is", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([
      run({
        codeSystems: [{ status: "UNKNOWN" } as never],
      }),
    ]);

    const sheet = (await readWorkbook(await generate())).worksheets[0];

    expect(sheet.getRow(2).values).toEqual([undefined, "", "", "UNKNOWN", ""]);
  });

  it("tolerates a run with no codeSystems property", async () => {
    getFailedCodeSystemRuns.mockResolvedValue([
      run({ codeSystems: undefined as never }),
    ]);

    const sheet = (await readWorkbook(await generate())).worksheets[0];

    expect(sheet.getCell("A2").value).toBe("No Failed or Skipped Code Systems");
  });

  it("rejects when the runs cannot be retrieved", async () => {
    getFailedCodeSystemRuns.mockRejectedValue(
      new Error("Unable to retrieve the failed code systems")
    );

    await expect(generate()).rejects.toThrow(
      "Unable to retrieve the failed code systems"
    );
  });

  it("does not fetch data if the export is already aborted", async () => {
    controller.abort();

    await expect(generate()).rejects.toMatchObject({ name: "AbortError" });
    expect(getFailedCodeSystemRuns).not.toHaveBeenCalled();
  });

  it("does not build a workbook when the export is aborted while fetching", async () => {
    getFailedCodeSystemRuns.mockImplementationOnce(async () => {
      controller.abort();
      return [run()];
    });

    await expect(generate()).rejects.toMatchObject({ name: "AbortError" });
  });
});
