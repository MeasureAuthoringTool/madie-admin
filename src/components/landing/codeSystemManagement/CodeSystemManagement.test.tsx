import * as React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CodeSystemManagement from "./CodeSystemManagement";
// @ts-ignore
import {
  CodeSystemJobStatus,
  useTerminologyServiceApi,
} from "@madie/madie-util";
import userEvent from "@testing-library/user-event";
import {
  generateFailedCodeSystemReport,
  generateMissingVsacVersionReport,
} from "./codeSystemReport";
import { downloadBlobAsFile } from "../../common/exportUtils";

jest.mock("./codeSystemReport");
jest.mock("../../common/exportUtils", () => ({
  ...jest.requireActual("../../common/exportUtils"),
  downloadBlobAsFile: jest.fn(),
}));

jest.mock("@madie/madie-util", () => ({
  useTerminologyServiceApi: jest.fn(),
  CodeSystemJobStatus: {
    RUNNING: "RUNNING",
    COMPLETED: "COMPLETED",
    COMPLETED_WITH_FAILURES: "COMPLETED_WITH_FAILURES",
    FAILED: "FAILED",
  },
}));

describe("CodeSystemManagement", () => {
  const mockTrigger = jest.fn();
  const mockGetCodeSystemJobStatus = jest.fn();
  const mockGetCodeSystems = jest.fn();
  const mockExportCodeSystems = jest.fn();
  const mockCreateCodeSystem = jest.fn();
  const mockUpdateCodeSystem = jest.fn();
  const mockDeleteCodeSystem = jest.fn();
  const mockGetFailedCodeSystemRuns = jest.fn();
  const mockGenerateReport = generateMissingVsacVersionReport as jest.Mock;
  const mockGenerateFailedReport = generateFailedCodeSystemReport as jest.Mock;

  const existingCodeSystem = {
    id: "cs-1",
    title: "Example Title",
    name: "example",
    version: { fhirVersion: "4.0.1", vsacVersion: "2024" },
    fullUrl: "http://example.com",
    oid: "1.2.3",
    lastUpdated: "2025-01-01T00:00:00Z",
    isLatestVersion: true,
    isInVsac: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    Object.defineProperty(window.URL, "createObjectURL", {
      writable: true,
      value: jest.fn(() => "blob:code-system-export"),
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      writable: true,
      value: jest.fn(),
    });

    mockGetCodeSystems.mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 25,
      numberOfElements: 0,
    });
    mockGetCodeSystemJobStatus.mockResolvedValue(undefined);
    mockCreateCodeSystem.mockResolvedValue({});
    mockUpdateCodeSystem.mockResolvedValue({});
    mockDeleteCodeSystem.mockResolvedValue({});
    mockExportCodeSystems.mockResolvedValue(new Blob(["code systems"]));
    mockGenerateReport.mockResolvedValue(new Blob(["missing VSAC versions"]));
    mockGenerateFailedReport.mockResolvedValue(
      new Blob(["failed code systems"])
    );

    (useTerminologyServiceApi as jest.Mock).mockReturnValue({
      triggerUpdateCodeSystems: mockTrigger,
      getCodeSystemJobStatus: mockGetCodeSystemJobStatus,
      getCodeSystems: mockGetCodeSystems,
      exportCodeSystems: mockExportCodeSystems,
      createCodeSystem: mockCreateCodeSystem,
      updateCodeSystem: mockUpdateCodeSystem,
      deleteCodeSystem: mockDeleteCodeSystem,
      getFailedCodeSystemRuns: mockGetFailedCodeSystemRuns,
    });
  });

  it("renders the code system management container", () => {
    render(<CodeSystemManagement />);
    expect(screen.getByTestId("code-system-management")).toBeInTheDocument();
  });

  it("applies the code-system-management class to the container", () => {
    render(<CodeSystemManagement />);
    const container = screen.getByTestId("code-system-management");
    expect(container).toHaveClass("code-system-management");
  });

  it("renders the update button", () => {
    render(<CodeSystemManagement />);
    expect(
      screen.getByTestId("update-code-systems-button")
    ).toBeInTheDocument();
  });

  it("renders the reports dropdown button", () => {
    render(<CodeSystemManagement />);

    expect(
      screen.getByTestId("code-system-reports-button")
    ).toBeInTheDocument();
    expect(screen.getByText("Reports")).toBeInTheDocument();
  });

  it("places the add, update, and reports actions in one row", () => {
    render(<CodeSystemManagement />);

    const actionsRow = screen
      .getByTestId("add-code-system-button")
      .closest(".code-system-actions-row");

    const updateButton = screen.getByTestId("update-code-systems-button");
    const updateNotice = screen.getByText(/this is an asynchronous job/i);

    expect(actionsRow).toContainElement(updateButton);
    expect(actionsRow).toContainElement(
      screen.getByTestId("code-system-reports-button")
    );
    expect(updateButton.parentElement).toHaveClass("code-system-update-action");
    expect(updateButton.parentElement.nextElementSibling).toBe(updateNotice);
    expect(updateNotice).toHaveClass("code-system-update-notice");
    expect(updateNotice.parentElement).toHaveClass(
      "code-system-primary-actions"
    );
    expect(actionsRow?.lastElementChild).toHaveClass("code-system-reports");
  });

  it("calls API and shows success toast when update succeeds", async () => {
    mockTrigger.mockResolvedValueOnce({});

    render(<CodeSystemManagement />);

    fireEvent.click(screen.getByTestId("update-code-systems-button"));

    await waitFor(() => {
      expect(mockTrigger).toHaveBeenCalled();
    });

    expect(
      screen.getByText("Update Code Systems job has been started")
    ).toBeInTheDocument();

    expect(
      screen.getByTestId("update-vses-success-message")
    ).toBeInTheDocument();
  });

  it("shows error toast when API call fails", async () => {
    mockTrigger.mockRejectedValueOnce(
      new Error("Code System update Job already running.")
    );

    render(<CodeSystemManagement />);

    fireEvent.click(screen.getByTestId("update-code-systems-button"));

    await waitFor(() => {
      expect(mockTrigger).toHaveBeenCalled();
    });

    expect(
      screen.getByText("Code System update Job already running.")
    ).toBeInTheDocument();

    expect(screen.getByTestId("update-vses-error-message")).toBeInTheDocument();
  });

  it("closes the toast when close button is clicked", async () => {
    mockTrigger.mockResolvedValueOnce({});

    render(<CodeSystemManagement />);

    fireEvent.click(screen.getByTestId("update-code-systems-button"));

    await waitFor(() => {
      expect(
        screen.getByText("Update Code Systems job has been started")
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("close-toast-button"));

    await waitFor(() => {
      expect(
        screen.queryByText("Update Code Systems job has been started")
      ).not.toBeInTheDocument();
    });
  });

  it("renders the asynchronous update notice", () => {
    render(<CodeSystemManagement />);

    expect(
      screen.getByText(
        "This is an asynchronous job to be executed as part of the release process. Avoid running outside of a release, unless we cannot wait to run the job during the next release. This could impact users while running. Expect a 5 - 10 min runtime. Please continue to have a nice day!"
      )
    ).toBeInTheDocument();
  });

  describe("code system update status", () => {
    const completedAt = "2026-11-09T15:04:05Z";

    it("reserves the status column while the status loads and after it arrives", async () => {
      //given
      let resolveStatus: (value: unknown) => void;
      mockGetCodeSystemJobStatus.mockReturnValue(
        new Promise((resolve) => {
          resolveStatus = resolve;
        })
      );

      //when
      render(<CodeSystemManagement />);
      const column = screen.getByTestId(
        "update-code-systems-button"
      ).nextElementSibling;

      //then
      expect(column).toHaveClass("code-system-update-status-column");
      expect(column).toBeEmptyDOMElement();

      //when
      resolveStatus({
        status: CodeSystemJobStatus.COMPLETED_WITH_FAILURES,
        completedAt,
      });
      const status = await screen.findByTestId("code-system-update-status");

      //then
      expect(column).toContainElement(status);
      expect(
        screen.getByTestId("update-code-systems-button").nextElementSibling
      ).toBe(column);
    });

    it("shows partial completion with the date and Failed Code System Report guidance", async () => {
      //given
      mockGetCodeSystemJobStatus.mockResolvedValue({
        status: CodeSystemJobStatus.COMPLETED_WITH_FAILURES,
        completedAt,
      });

      //when
      render(<CodeSystemManagement />);
      const status = await screen.findByTestId("code-system-update-status");

      //then
      expect(status).toHaveTextContent(
        `Completed with failures: ${new Date(
          completedAt
        ).toLocaleString()}. Review the Failed Code System Report for details.`
      );
      expect(status).not.toHaveTextContent("Last Updated:");
      expect(status).not.toHaveTextContent(
        "Most recent Code System update Failed:"
      );
      expect(
        screen.getByTestId("update-code-systems-button").nextElementSibling
      ).toContainElement(status);
      expect(mockExportCodeSystems).not.toHaveBeenCalled();
      expect(downloadBlobAsFile).not.toHaveBeenCalled();
    });

    it("shows the running message next to the update button", async () => {
      //given
      mockGetCodeSystemJobStatus.mockResolvedValue({
        status: CodeSystemJobStatus.RUNNING,
      });

      //when
      render(<CodeSystemManagement />);

      const status = await screen.findByTestId("code-system-update-status");
      //then
      expect(status).toHaveTextContent("Code System Update Running...");
      expect(status).not.toHaveTextContent("Last Updated");
      expect(
        screen.getByTestId("update-code-systems-button").nextElementSibling
      ).toContainElement(status);
    });

    it("shows the last updated date of the latest completed job", async () => {
      mockGetCodeSystemJobStatus.mockResolvedValue({
        status: CodeSystemJobStatus.COMPLETED,
        completedAt,
      });

      render(<CodeSystemManagement />);

      expect(
        await screen.findByTestId("code-system-update-status")
      ).toHaveTextContent(
        `Last Updated: ${new Date(completedAt).toLocaleString()}`
      );
    });

    it("shows the failed date when the latest job failed", async () => {
      mockGetCodeSystemJobStatus.mockResolvedValue({
        status: CodeSystemJobStatus.FAILED,
        completedAt,
      });

      render(<CodeSystemManagement />);

      expect(
        await screen.findByTestId("code-system-update-status")
      ).toHaveTextContent(
        `Most recent Code System update Failed: ${new Date(
          completedAt
        ).toLocaleString()}`
      );
    });

    it("shows no status when no job has run yet", async () => {
      render(<CodeSystemManagement />);

      await waitFor(() => {
        expect(mockGetCodeSystemJobStatus).toHaveBeenCalled();
      });
      expect(
        screen.queryByTestId("code-system-update-status")
      ).not.toBeInTheDocument();
    });

    it("shows an error toast when the status request fails", async () => {
      mockGetCodeSystemJobStatus.mockRejectedValue(new Error("fail"));

      render(<CodeSystemManagement />);

      expect(
        await screen.findByText("Unable to load the code system update status.")
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("update-vses-error-message")
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("code-system-update-status")
      ).not.toBeInTheDocument();
    });

    it("shows the running message once the update job is started", async () => {
      mockGetCodeSystemJobStatus.mockResolvedValue({
        status: CodeSystemJobStatus.COMPLETED,
        completedAt,
      });
      mockTrigger.mockResolvedValueOnce({});

      render(<CodeSystemManagement />);

      expect(
        await screen.findByTestId("code-system-update-status")
      ).toHaveTextContent("Last Updated:");

      fireEvent.click(screen.getByTestId("update-code-systems-button"));

      await waitFor(() => {
        expect(
          screen.getByTestId("code-system-update-status")
        ).toHaveTextContent("Code System Update Running...");
      });
      expect(screen.getByTestId("update-code-systems-button")).toBeDisabled();
    });

    it("keeps the current status when the update job fails to start", async () => {
      mockGetCodeSystemJobStatus.mockResolvedValue({
        status: CodeSystemJobStatus.COMPLETED,
        completedAt,
      });
      mockTrigger.mockRejectedValueOnce(new Error("already running"));

      render(<CodeSystemManagement />);

      expect(
        await screen.findByTestId("code-system-update-status")
      ).toHaveTextContent("Last Updated:");

      fireEvent.click(screen.getByTestId("update-code-systems-button"));

      expect(await screen.findByText("already running")).toBeInTheDocument();
      expect(screen.getByTestId("code-system-update-status")).toHaveTextContent(
        "Last Updated:"
      );
    });
  });

  describe("preventing concurrent code system update jobs", () => {
    const alreadyRunningMessage = "Code System update Job already running.";

    it("disables the update button when a job is running on page load", async () => {
      mockGetCodeSystemJobStatus.mockResolvedValue({
        status: CodeSystemJobStatus.RUNNING,
      });

      render(<CodeSystemManagement />);

      await screen.findByTestId("code-system-update-status");
      expect(screen.getByTestId("update-code-systems-button")).toBeDisabled();
    });

    it.each([
      [
        "the last job completed",
        {
          status: CodeSystemJobStatus.COMPLETED,
          completedAt: "2026-11-09T15:04:05Z",
        },
      ],
      [
        "the last job failed",
        {
          status: CodeSystemJobStatus.FAILED,
          completedAt: "2026-11-09T15:04:05Z",
        },
      ],
    ])("enables the update button when %s", async (_, jobState) => {
      mockGetCodeSystemJobStatus.mockResolvedValue(jobState);

      render(<CodeSystemManagement />);

      await screen.findByTestId("code-system-update-status");
      expect(screen.getByTestId("update-code-systems-button")).toBeEnabled();
    });

    it("enables the update button when no job has run yet", async () => {
      render(<CodeSystemManagement />);

      await waitFor(() => {
        expect(mockGetCodeSystemJobStatus).toHaveBeenCalled();
      });
      expect(screen.getByTestId("update-code-systems-button")).toBeEnabled();
    });

    it("does not start a job when one started after the page loaded", async () => {
      mockGetCodeSystemJobStatus
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ status: CodeSystemJobStatus.RUNNING });

      render(<CodeSystemManagement />);

      fireEvent.click(screen.getByTestId("update-code-systems-button"));

      expect(
        await screen.findByText(alreadyRunningMessage)
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("update-vses-error-message")
      ).toBeInTheDocument();
      expect(mockTrigger).not.toHaveBeenCalled();
      expect(screen.getByTestId("update-code-systems-button")).toBeDisabled();
      expect(screen.getByTestId("code-system-update-status")).toHaveTextContent(
        "Code System Update Running..."
      );
    });

    it("does not send the request when the status check before it fails", async () => {
      mockGetCodeSystemJobStatus
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error("status unavailable"));

      render(<CodeSystemManagement />);

      fireEvent.click(screen.getByTestId("update-code-systems-button"));

      expect(await screen.findByText("status unavailable")).toBeInTheDocument();
      expect(mockTrigger).not.toHaveBeenCalled();
    });
  });

  it("requests code systems with default paging and sorting", async () => {
    const mockGet = jest.fn().mockResolvedValue({
      content: [],
      totalPages: 0,
      totalElements: 0,
      numberOfElements: 0,
    });
    (useTerminologyServiceApi as jest.Mock).mockReturnValue({
      triggerUpdateCodeSystems: mockTrigger,
      getCodeSystemJobStatus: mockGetCodeSystemJobStatus,
      getCodeSystems: mockGet,
    });
    render(<CodeSystemManagement />);
    await waitFor(() => {
      expect(mockGet).toHaveBeenCalled();
    });
    expect(mockGet).toHaveBeenCalledWith(0, 25, "title,false", "", "");
  });

  it("applies search text and clears it", async () => {
    const mockGet = jest.fn().mockResolvedValue({
      content: [],
      totalPages: 0,
      totalElements: 0,
      numberOfElements: 0,
    });
    (useTerminologyServiceApi as jest.Mock).mockReturnValue({
      triggerUpdateCodeSystems: mockTrigger,
      getCodeSystemJobStatus: mockGetCodeSystemJobStatus,
      getCodeSystems: mockGet,
      exportCodeSystems: mockExportCodeSystems,
    });

    render(<CodeSystemManagement />);

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith(0, 25, "title,false", "", "");
    });

    const searchInput = screen.getByTestId("code-system-search-input");
    await userEvent.type(searchInput, "example");
    await userEvent.click(screen.getByTestId("code-system-trigger-search"));

    await waitFor(() => {
      expect(mockGet).toHaveBeenLastCalledWith(
        0,
        25,
        "title,false",
        "",
        "example"
      );
    });

    await userEvent.click(screen.getByTestId("code-system-clear-search"));

    await waitFor(() => {
      expect(mockGet).toHaveBeenLastCalledWith(0, 25, "title,false", "", "");
    });
  });

  it("shows loading message while fetching code systems", async () => {
    let resolvePromise: (value: {
      content: [
        {
          id: string;
          title: string;
          name: string;
          version: { fhirVersion: string };
          fullUrl: string;
          lastUpdated: string;
          isLatestVersion: boolean;
          isInVsac: boolean;
        }
      ];
      totalElements: number;
      totalPages: number;
      number: number;
      size: number;
      numberOfElements: number;
    }) => void;
    const pendingPromise = new Promise((res) => {
      resolvePromise = res;
    });
    const mockGet = jest.fn().mockReturnValue(pendingPromise);
    (useTerminologyServiceApi as jest.Mock).mockReturnValue({
      triggerUpdateCodeSystems: mockTrigger,
      getCodeSystemJobStatus: mockGetCodeSystemJobStatus,
      getCodeSystems: mockGet,
      exportCodeSystems: mockExportCodeSystems,
    });
    render(<CodeSystemManagement />);
    // loading should be visible while the promise is pending
    expect(screen.getByTestId("loading-message")).toBeInTheDocument();
    // resolve the promise to finish loading
    resolvePromise({
      content: [
        {
          id: "cs-1",
          title: "Example Title",
          name: "example",
          version: { fhirVersion: "4.0.1" },
          fullUrl: "http://example.com",
          lastUpdated: "2025-01-01T00:00:00Z",
          isLatestVersion: true,
          isInVsac: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10,
      numberOfElements: 1,
    });
    await waitFor(() => {
      expect(screen.queryByTestId("loading-message")).not.toBeInTheDocument();
    });
  });

  it("renders table when code systems exist and hides empty message", async () => {
    const codeSystems = [
      {
        id: "cs-1",
        title: "Example Title",
        name: "example",
        version: { fhirVersion: "4.0.1" },
        fullUrl: "http://example.com",
        lastUpdated: new Date().toISOString(),
        isLatestVersion: true,
        isInVsac: true,
      },
    ];
    const mockGet = jest.fn().mockResolvedValue({
      content: codeSystems,
      totalPages: 1,
      totalElements: 1,
      numberOfElements: 1,
      number: 0,
      size: 10,
    });
    (useTerminologyServiceApi as jest.Mock).mockReturnValue({
      triggerUpdateCodeSystems: mockTrigger,
      getCodeSystemJobStatus: mockGetCodeSystemJobStatus,
      getCodeSystems: mockGet,
      exportCodeSystems: mockExportCodeSystems,
    });
    render(<CodeSystemManagement />);
    await waitFor(() => {
      expect(screen.getByTestId("code-system-table")).toBeInTheDocument();
    });
    expect(
      screen.queryByTestId("no-code-systems-message")
    ).not.toBeInTheDocument();
  });

  it("shows error toast when loading code systems fails", async () => {
    const mockGet = jest
      .fn()
      .mockRejectedValue(new Error("Failed to load code systems"));
    (useTerminologyServiceApi as jest.Mock).mockReturnValue({
      triggerUpdateCodeSystems: mockTrigger,
      getCodeSystemJobStatus: mockGetCodeSystemJobStatus,
      getCodeSystems: mockGet,
      exportCodeSystems: mockExportCodeSystems,
    });
    render(<CodeSystemManagement />);
    await waitFor(() => {
      expect(
        screen.getByText("Failed to load code systems")
      ).toBeInTheDocument();
    });
    expect(screen.getByTestId("update-vses-error-message")).toBeInTheDocument();
  });

  it("renders the sort headers for code systems", async () => {
    mockGetCodeSystems.mockResolvedValue({
      content: [
        {
          id: "cs-1",
          title: "Example Title",
          name: "example",
          version: { fhirVersion: "4.0.1" },
          fullUrl: "http://example.com",
          lastUpdated: "2025-01-01T00:00:00Z",
          isLatestVersion: true,
        },
      ],
      totalElements: 1,
      totalPages: 2,
      number: 0,
      size: 10,
      numberOfElements: 1,
    });

    render(<CodeSystemManagement />);

    await waitFor(() => {
      expect(mockGetCodeSystems).toHaveBeenCalledWith(
        0,
        25,
        "title,false",
        "",
        ""
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("code-system-table")).toBeInTheDocument();
    });

    const lastUpdatedHeader = screen.getByRole("columnheader", {
      name: /Last Updated/i,
    });
    expect(lastUpdatedHeader).toBeInTheDocument();

    await userEvent.click(lastUpdatedHeader);

    expect(mockGetCodeSystems).toHaveBeenCalledTimes(1);
  });

  it("reloads value sets when page changes", async () => {
    mockGetCodeSystems.mockResolvedValue({
      content: [
        {
          id: "cs-1",
          title: "Example Title",
          name: "example",
          version: { fhirVersion: "4.0.1" },
          fullUrl: "http://example.com",
          lastUpdated: "2025-01-01T00:00:00Z",
          isLatestVersion: true,
          isInVsac: true,
        },
      ],
      totalElements: 25,
      totalPages: 2,
      number: 0,
      size: 10,
      numberOfElements: 10,
    });

    render(<CodeSystemManagement />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Go to page 2" })
      ).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: "Go to page 2" }));

    await waitFor(() => {
      expect(mockGetCodeSystems).toHaveBeenLastCalledWith(
        1,
        25,
        "title,false",
        "",
        ""
      );
    });
  });

  it("exports all code systems from the reports menu", async () => {
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("code-system-reports-button"));
    await userEvent.click(
      screen.getByTestId("code-system-report-all-code-systems")
    );

    await waitFor(() => {
      expect(mockExportCodeSystems).toHaveBeenCalledWith(
        {},
        expect.any(AbortSignal)
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText("All Code Systems report exported successfully")
      ).toBeInTheDocument();
    });

    expect(
      screen.getByTestId("update-vses-success-message")
    ).toBeInTheDocument();
    expect(mockGenerateReport).not.toHaveBeenCalled();
  });

  it("places the missing VSAC version and failed code system reports below All Code Systems", async () => {
    render(<CodeSystemManagement />);
    await userEvent.click(screen.getByTestId("code-system-reports-button"));

    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent)
    ).toEqual([
      "All Code Systems",
      "Code Systems Missing VSAC Version",
      "Failed Code System Report",
    ]);
  });

  it("downloads the failed code system report with the required filename", async () => {
    const blob = new Blob(["failed code systems"]);
    mockGenerateFailedReport.mockResolvedValueOnce(blob);
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("code-system-reports-button"));
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Failed Code System Report" })
    );

    await waitFor(() => {
      expect(downloadBlobAsFile).toHaveBeenCalledWith(
        blob,
        expect.stringMatching(/^Failed_Code_Systems_\d{8}_\d{6}\.xlsx$/)
      );
    });
    expect(mockGenerateFailedReport).toHaveBeenCalledWith(
      expect.objectContaining({
        getFailedCodeSystemRuns: mockGetFailedCodeSystemRuns,
      }),
      expect.any(AbortSignal)
    );
    expect(mockGenerateReport).not.toHaveBeenCalled();
    expect(mockExportCodeSystems).not.toHaveBeenCalled();
    expect(
      screen.getByText("Failed Code System report exported successfully")
    ).toBeInTheDocument();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });

  it("shows an error when the failed code system report cannot be generated", async () => {
    mockGenerateFailedReport.mockRejectedValueOnce(
      new Error("Unable to retrieve the failed code systems")
    );
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("code-system-reports-button"));
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Failed Code System Report" })
    );

    await waitFor(() => {
      expect(
        screen.getByText("Unable to retrieve the failed code systems")
      ).toBeInTheDocument();
    });
    expect(downloadBlobAsFile).not.toHaveBeenCalled();
    expect(screen.getByTestId("code-system-reports-button")).not.toBeDisabled();
  });

  it.each(["AbortError", "CanceledError"])(
    "stays quiet when the failed code system report is cancelled with a %s",
    async (name) => {
      const cancelled = new Error("cancelled");
      cancelled.name = name;
      mockGenerateFailedReport.mockRejectedValueOnce(cancelled);
      render(<CodeSystemManagement />);

      await userEvent.click(screen.getByTestId("code-system-reports-button"));
      await userEvent.click(
        screen.getByRole("menuitem", { name: "Failed Code System Report" })
      );

      await waitFor(() => {
        expect(
          screen.getByTestId("code-system-reports-button")
        ).not.toBeDisabled();
      });
      expect(downloadBlobAsFile).not.toHaveBeenCalled();
      expect(screen.queryByText("cancelled")).not.toBeInTheDocument();
    }
  );

  it("downloads the missing VSAC version report with the required filename", async () => {
    const blob = new Blob(["missing VSAC versions"]);
    mockGenerateReport.mockResolvedValueOnce(blob);
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("code-system-reports-button"));
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Code Systems Missing VSAC Version",
      })
    );

    await waitFor(() => {
      expect(downloadBlobAsFile).toHaveBeenCalledWith(
        blob,
        expect.stringMatching(
          /^Code_Systems_Missing_VSAC_Version_In_MADiE_\d{8}_\d{6}\.xlsx$/
        )
      );
    });
    expect(mockGenerateReport).toHaveBeenCalledWith(
      expect.objectContaining({ getCodeSystems: mockGetCodeSystems }),
      expect.any(AbortSignal)
    );
    expect(mockExportCodeSystems).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Code Systems Missing VSAC Version report exported successfully"
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });

  it("disables Reports during generation and aborts the export on unmount", async () => {
    mockGenerateReport.mockReturnValueOnce(new Promise(() => {}));
    const { unmount } = render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("code-system-reports-button"));
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Code Systems Missing VSAC Version",
      })
    );

    expect(screen.getByTestId("code-system-reports-button")).toBeDisabled();
    const signal = mockGenerateReport.mock.calls[0][1] as AbortSignal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
    expect(downloadBlobAsFile).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("Report generation failed"), "Report generation failed"],
    [null, "Unable to export code systems."],
  ])(
    "shows export errors without downloading a report",
    async (error, message) => {
      mockGenerateReport.mockRejectedValueOnce(error);
      render(<CodeSystemManagement />);

      await userEvent.click(screen.getByTestId("code-system-reports-button"));
      await userEvent.click(
        screen.getByRole("menuitem", {
          name: "Code Systems Missing VSAC Version",
        })
      );

      await waitFor(() => {
        expect(screen.getByText(message)).toBeInTheDocument();
      });
      expect(
        screen.getByTestId("update-vses-error-message")
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("code-system-reports-button")
      ).not.toBeDisabled();
      expect(downloadBlobAsFile).not.toHaveBeenCalled();
    }
  );

  it("renders pagination controls for multiple pages", async () => {
    mockGetCodeSystems.mockResolvedValue({
      content: [
        {
          id: "cs-1",
          title: "Example Title",
          name: "example",
          version: { fhirVersion: "4.0.1" },
          fullUrl: "http://example.com",
          lastUpdated: "2025-01-01T00:00:00Z",
          isLatestVersion: true,
          isInVsac: true,
        },
      ],
      totalElements: 25,
      totalPages: 2,
      number: 0,
      size: 10,
      numberOfElements: 10,
    });

    render(<CodeSystemManagement />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Go to page 2" })
      ).toBeInTheDocument();
    });

    expect(mockGetCodeSystems).toHaveBeenCalledWith(
      0,
      25,
      "title,false",
      "",
      ""
    );
  });
  it("toggles title sort from ASC to DESC", async () => {
    mockGetCodeSystems.mockResolvedValue({
      content: [
        {
          id: "cs-1",
          title: "Example Title",
          name: "example",
          version: { fhirVersion: "4.0.1" },
          fullUrl: "http://example.com",
          lastUpdated: "2025-01-01T00:00:00Z",
          isLatestVersion: true,
          isInVsac: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10,
      numberOfElements: 1,
    });

    render(<CodeSystemManagement />);

    await waitFor(() => {
      expect(screen.getByTestId("header-title")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("header-title"));

    await waitFor(() => {
      expect(mockGetCodeSystems).toHaveBeenLastCalledWith(
        0,
        25,
        "title,true",
        "",
        ""
      );
    });
  });
  it("changes sort column to lastUpdated", async () => {
    mockGetCodeSystems.mockResolvedValue({
      content: [
        {
          id: "cs-1",
          title: "Example Title",
          name: "example",
          version: { fhirVersion: "4.0.1" },
          fullUrl: "http://example.com",
          lastUpdated: "2025-01-01T00:00:00Z",
          isLatestVersion: true,
          isInVsac: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10,
      numberOfElements: 1,
    });

    render(<CodeSystemManagement />);

    await waitFor(() => {
      expect(screen.getByTestId("header-lastUpdated")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("header-lastUpdated"));

    await waitFor(() => {
      expect(mockGetCodeSystems).toHaveBeenLastCalledWith(
        0,
        25,
        "lastUpdated,false",
        "",
        ""
      );
    });
  });

  it("renders VSAC Version between FHIR Version and Full URL, and OID between Full URL and Last Updated", async () => {
    mockGetCodeSystems.mockResolvedValue({
      content: [
        existingCodeSystem,
        {
          id: "cs-2",
          title: "No VSAC",
          name: "novsac",
          version: { fhirVersion: "1.0" },
          fullUrl: "http://example.com/2",
          lastUpdated: "2025-01-01T00:00:00Z",
          isLatestVersion: false,
          isInVsac: false,
        },
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 25,
      numberOfElements: 2,
    });

    render(<CodeSystemManagement />);

    await waitFor(() => {
      expect(screen.getByTestId("header-vsacVersion")).toBeInTheDocument();
    });
    expect(screen.getByTestId("header-oid")).toBeInTheDocument();

    const headers = screen
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    const fhirIndex = headers.findIndex((h) => h.includes("FHIR Version"));
    expect(headers[fhirIndex + 1]).toContain("VSAC Version");
    expect(headers[fhirIndex + 2]).toContain("Full URL");
    expect(headers[fhirIndex + 3]).toContain("OID");
    expect(headers[fhirIndex + 4]).toContain("Last Updated");

    const vsacVersions = screen.getAllByTestId("code-system-vsac-version");
    expect(vsacVersions[0]).toHaveTextContent("2024");
    expect(vsacVersions[1]).toHaveTextContent("-");

    const oids = screen.getAllByTestId("code-system-oid");
    expect(oids[0]).toHaveTextContent("1.2.3");
    expect(oids[1]).toHaveTextContent("-");
  });

  it.each([["vsacVersion"], ["oid"]])(
    "cycles %s sort through ASC, DESC, and default",
    async (sortKey) => {
      mockGetCodeSystems.mockResolvedValue({
        content: [existingCodeSystem],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 25,
        numberOfElements: 1,
      });

      render(<CodeSystemManagement />);
      const header = `header-${sortKey}`;

      await waitFor(() => {
        expect(screen.getByTestId(header)).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId(header));
      await waitFor(() => {
        expect(mockGetCodeSystems).toHaveBeenLastCalledWith(
          0,
          25,
          `${sortKey},false`,
          "",
          ""
        );
      });

      await waitFor(() => {
        expect(screen.getByTestId(header)).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId(header));
      await waitFor(() => {
        expect(mockGetCodeSystems).toHaveBeenLastCalledWith(
          0,
          25,
          `${sortKey},true`,
          "",
          ""
        );
      });

      await waitFor(() => {
        expect(screen.getByTestId(header)).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId(header));
      await waitFor(() => {
        expect(mockGetCodeSystems).toHaveBeenLastCalledWith(
          0,
          25,
          undefined,
          "",
          ""
        );
      });
    }
  );

  it("opens add code system modal when add button is clicked", async () => {
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("add-code-system-button"));

    expect(screen.getByText("Add New Code System Data")).toBeInTheDocument();
    expect(
      screen.getByTestId("add-code-system-title-input")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("add-code-system-name-input")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("add-code-system-fhir-version-input")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("add-code-system-vsac-version-input")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("add-code-system-full-url-input")
    ).toBeInTheDocument();
    expect(screen.getByTestId("add-code-system-oid-input")).toBeInTheDocument();
    expect(
      screen.getByTestId("add-code-system-latest-checkbox")
    ).toBeInTheDocument();
  });

  it("keeps save disabled until required fields are filled", async () => {
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("add-code-system-button"));

    expect(
      screen.getByText("Utilized in CQL Builder and test case Builder")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Title optional and not utilized in MADiE")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Enter the OID in the format urn:oid:\[OID\]/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Check this box if the code system can be found in VSAC."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "VSAC Version is required if codesystem is found in VSAC"
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Selecting Latest identifies this record/)
    ).toBeInTheDocument();

    const saveButton = screen.getByTestId("add-code-system-save-button");
    expect(saveButton).toBeDisabled();

    await userEvent.type(
      screen.getByTestId("add-code-system-name-input"),
      "SNOMED"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-fhir-version-input"),
      "4.0.1"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-full-url-input"),
      "http://example.com"
    );

    expect(saveButton).toBeDisabled();

    await userEvent.type(
      screen.getByTestId("add-code-system-oid-input"),
      "1.2.3"
    );

    expect(saveButton).toBeEnabled();
  });

  it("closes add code system modal on cancel", async () => {
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("add-code-system-button"));
    expect(screen.getByText("Add New Code System Data")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("add-code-system-cancel-button"));

    await waitFor(() => {
      expect(
        screen.queryByText("Add New Code System Data")
      ).not.toBeInTheDocument();
    });
  });

  it("saves add code system modal data", async () => {
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("add-code-system-button"));

    await userEvent.type(
      screen.getByTestId("add-code-system-name-input"),
      "SNOMED"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-fhir-version-input"),
      "4.0.1"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-full-url-input"),
      "http://example.com"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-oid-input"),
      "1.2.3"
    );

    await userEvent.click(screen.getByTestId("add-code-system-save-button"));

    await waitFor(() => {
      expect(mockCreateCodeSystem).toHaveBeenCalled();
    });
  });

  it("calls createCodeSystem API and shows success toast on save", async () => {
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("add-code-system-button"));
    await userEvent.type(
      screen.getByTestId("add-code-system-title-input"),
      "Example"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-name-input"),
      "SNOMED"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-fhir-version-input"),
      "4.0.1"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-vsac-version-input"),
      "2024"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-full-url-input"),
      "http://example.com"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-oid-input"),
      "1.2.3"
    );
    await userEvent.click(
      screen.getByTestId("add-code-system-latest-checkbox")
    );

    await userEvent.click(screen.getByTestId("add-code-system-save-button"));

    await waitFor(() => {
      expect(mockCreateCodeSystem).toHaveBeenCalledWith({
        title: "Example",
        name: "SNOMED",
        fullUrl: "http://example.com",
        oid: "1.2.3",
        isLatestVersion: true,
        isInVsac: true,
        version: {
          fhirVersion: "4.0.1",
          vsacVersion: "2024",
        },
      });
    });

    expect(
      screen.getByText("Code System created successfully")
    ).toBeInTheDocument();
  });

  it("shows error toast when createCodeSystem fails", async () => {
    mockCreateCodeSystem.mockRejectedValueOnce({
      response: {
        data: {
          message: "Unable to create code system",
        },
      },
    });

    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("add-code-system-button"));
    await userEvent.type(
      screen.getByTestId("add-code-system-name-input"),
      "SNOMED"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-fhir-version-input"),
      "4.0.1"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-full-url-input"),
      "http://example.com"
    );
    await userEvent.type(
      screen.getByTestId("add-code-system-oid-input"),
      "1.2.3"
    );

    await userEvent.click(screen.getByTestId("add-code-system-save-button"));

    await waitFor(() => {
      expect(mockCreateCodeSystem).toHaveBeenCalled();
    });

    expect(
      screen.getByText("Unable to create code system")
    ).toBeInTheDocument();
    expect(screen.getByText("Add New Code System Data")).toBeInTheDocument();
  });

  it("closes add code system modal on X icon click", async () => {
    render(<CodeSystemManagement />);

    await userEvent.click(screen.getByTestId("add-code-system-button"));
    expect(screen.getByText("Add New Code System Data")).toBeInTheDocument();

    const closeButton = screen.getByRole("button", { name: /close/i });
    await userEvent.click(closeButton);

    await waitFor(() => {
      expect(
        screen.queryByText("Add New Code System Data")
      ).not.toBeInTheDocument();
    });
  });

  describe("delete code system", () => {
    const renderWithExistingCodeSystem = async () => {
      mockGetCodeSystems.mockResolvedValue({
        content: [existingCodeSystem],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 25,
        numberOfElements: 1,
      });

      render(<CodeSystemManagement />);

      await waitFor(() => {
        expect(screen.getByTestId("code-system-table")).toBeInTheDocument();
      });
    };

    it("opens delete confirmation dialog when delete icon is clicked", async () => {
      await renderWithExistingCodeSystem();

      await userEvent.click(screen.getByTestId("delete-code-system-cs-1"));

      expect(screen.getByTestId("delete-dialog")).toBeInTheDocument();
      expect(screen.getByText("Delete Code system")).toBeInTheDocument();
    });

    it("closes dialog and does not delete when cancel is clicked", async () => {
      await renderWithExistingCodeSystem();

      await userEvent.click(screen.getByTestId("delete-code-system-cs-1"));
      await userEvent.click(screen.getByTestId("delete-dialog-cancel-button"));

      await waitFor(() => {
        expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();
      });
      expect(mockDeleteCodeSystem).not.toHaveBeenCalled();
    });

    it("deletes the code system, reloads table, and shows success toast", async () => {
      mockGetCodeSystems
        .mockResolvedValueOnce({
          content: [existingCodeSystem],
          totalElements: 1,
          totalPages: 1,
          number: 0,
          size: 25,
          numberOfElements: 1,
        })
        .mockResolvedValueOnce({
          content: [],
          totalElements: 0,
          totalPages: 0,
          number: 0,
          size: 25,
          numberOfElements: 0,
        });

      render(<CodeSystemManagement />);

      await waitFor(() => {
        expect(
          screen.getByTestId("delete-code-system-cs-1")
        ).toBeInTheDocument();
      });

      await userEvent.click(screen.getByTestId("delete-code-system-cs-1"));
      await userEvent.click(
        screen.getByTestId("delete-dialog-continue-button")
      );

      await waitFor(() => {
        expect(mockDeleteCodeSystem).toHaveBeenCalledWith("cs-1");
      });

      await waitFor(() => {
        expect(mockGetCodeSystems).toHaveBeenCalledTimes(2);
      });

      expect(
        screen.getByText("Code system successfully deleted")
      ).toBeInTheDocument();
    });
  });

  describe("edit code system modal", () => {
    const renderWithExistingCodeSystem = async () => {
      mockGetCodeSystems.mockResolvedValue({
        content: [existingCodeSystem],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 25,
        numberOfElements: 1,
      });

      render(<CodeSystemManagement />);

      await waitFor(() => {
        expect(screen.getByTestId("code-system-table")).toBeInTheDocument();
      });

      await userEvent.click(screen.getByTestId("edit-code-system-cs-1"));

      expect(screen.getByText("Edit Code System Data")).toBeInTheDocument();
    };

    it("opens the edit modal populated with the selected code system's data", async () => {
      await renderWithExistingCodeSystem();

      expect(screen.getByTestId("add-code-system-title-input")).toHaveValue(
        "Example Title"
      );
      expect(screen.getByTestId("add-code-system-name-input")).toHaveValue(
        "example"
      );
      expect(
        screen.getByTestId("add-code-system-fhir-version-input")
      ).toHaveValue("4.0.1");
      expect(
        screen.getByTestId("add-code-system-vsac-version-input")
      ).toHaveValue("2024");
      expect(screen.getByTestId("add-code-system-full-url-input")).toHaveValue(
        "http://example.com"
      );
      expect(screen.getByTestId("add-code-system-oid-input")).toHaveValue(
        "1.2.3"
      );
      expect(
        screen.getByRole("checkbox", { name: "Available in VSAC" })
      ).toBeChecked();
      expect(
        screen.getByText("Utilized in CQL Builder and test case Builder")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Title optional and not utilized in MADiE")
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Enter the OID in the format urn:oid:\[OID\]/)
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Check this box if the code system can be found in VSAC."
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "VSAC Version is required if codesystem is found in VSAC"
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Selecting Latest identifies this record/)
      ).toBeInTheDocument();
    });

    it("keeps save disabled until existing data is changed, and disables it again when a required field is cleared", async () => {
      await renderWithExistingCodeSystem();

      const saveButton = screen.getByTestId("add-code-system-save-button");
      expect(saveButton).toBeDisabled();

      await userEvent.type(
        screen.getByTestId("add-code-system-oid-input"),
        "4"
      );

      expect(saveButton).toBeEnabled();

      await userEvent.clear(screen.getByTestId("add-code-system-oid-input"));

      expect(saveButton).toBeDisabled();

      await userEvent.type(
        screen.getByTestId("add-code-system-oid-input"),
        "1.2.3"
      );

      expect(saveButton).toBeDisabled();
    });

    it("resets edited fields and closes the modal on cancel without calling updateCodeSystem", async () => {
      await renderWithExistingCodeSystem();

      await userEvent.clear(screen.getByTestId("add-code-system-name-input"));
      await userEvent.type(
        screen.getByTestId("add-code-system-name-input"),
        "changed-name"
      );

      await userEvent.click(
        screen.getByTestId("add-code-system-cancel-button")
      );

      await waitFor(() => {
        expect(
          screen.queryByText("Edit Code System Data")
        ).not.toBeInTheDocument();
      });

      expect(mockUpdateCodeSystem).not.toHaveBeenCalled();

      await userEvent.click(screen.getByTestId("edit-code-system-cs-1"));

      expect(screen.getByTestId("add-code-system-name-input")).toHaveValue(
        "example"
      );
    });

    it("calls updateCodeSystem with the edited data and shows success toast on save", async () => {
      await renderWithExistingCodeSystem();

      await userEvent.clear(screen.getByTestId("add-code-system-name-input"));
      await userEvent.type(
        screen.getByTestId("add-code-system-name-input"),
        "updated-name"
      );

      await userEvent.click(screen.getByTestId("add-code-system-save-button"));

      await waitFor(() => {
        expect(mockUpdateCodeSystem).toHaveBeenCalledWith("cs-1", {
          title: "Example Title",
          name: "updated-name",
          fullUrl: "http://example.com",
          oid: "1.2.3",
          isLatestVersion: true,
          isInVsac: true,
          version: {
            fhirVersion: "4.0.1",
            vsacVersion: "2024",
          },
        });
      });

      expect(mockCreateCodeSystem).not.toHaveBeenCalled();
      expect(
        screen.getByText("Code System updated successfully")
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(
          screen.queryByText("Edit Code System Data")
        ).not.toBeInTheDocument();
      });
    });

    it("shows error toast when updateCodeSystem fails", async () => {
      mockUpdateCodeSystem.mockRejectedValueOnce({
        response: {
          data: {
            message: "Unable to update code system",
          },
        },
      });

      await renderWithExistingCodeSystem();

      await userEvent.clear(screen.getByTestId("add-code-system-name-input"));
      await userEvent.type(
        screen.getByTestId("add-code-system-name-input"),
        "updated-name"
      );

      await userEvent.click(screen.getByTestId("add-code-system-save-button"));

      await waitFor(() => {
        expect(mockUpdateCodeSystem).toHaveBeenCalled();
      });

      expect(
        screen.getByText("Unable to update code system")
      ).toBeInTheDocument();
      expect(screen.getByText("Edit Code System Data")).toBeInTheDocument();
    });
  });
});
