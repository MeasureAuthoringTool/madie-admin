import * as React from "react";

// Stubs for the shared action-center icons that live in @madie/madie-util
// (their real behavior is unit-tested there). Spread into a test's inline
// `jest.mock("@madie/madie-util", ...)` factory as `mockMeasureActionStubs`.
export const ExportAction = ({ onClick }: any) => {
  const [open, setOpen] = React.useState(false);
  return (
    <div>
      <button
        type="button"
        data-testid="export-action-btn"
        onClick={() => {
          setOpen(true);
        }}
      >
        Export
      </button>
      {open &&
        ["Executable Export", "Publishable Export"].map((type) => (
          <button
            key={type}
            type="button"
            data-testid={`${type.toLowerCase().replace(" ", "-")}-option`}
            onClick={() => onClick?.(type)}
          >
            {type}
          </button>
        ))}
    </div>
  );
};
export const ViewHRAction = ({ onClick }: any) => (
  <button data-testid="view-hr-action-btn" onClick={onClick}>
    View HR Action
  </button>
);
export const HistoryAction = ({ onClick }: any) => (
  <button data-testid="history-action-btn" onClick={onClick}>
    History Action
  </button>
);
export const CompareVersionsAction = ({ onClick }: any) => (
  <button data-testid="compare-versions-action-btn" onClick={onClick}>
    Compare Versions Action
  </button>
);
export const ChangeVersionAction = ({ measures, onClick }: any) => (
  <button
    data-testid="change-version-action-btn"
    disabled={measures?.length !== 1}
    onClick={() => onClick && onClick()}
  >
    Change Version #
  </button>
);
export const CloneAction = ({ measures, onClick }: any) => (
  <button
    data-testid="clone-action-btn"
    disabled={measures?.length !== 1}
    onClick={() => onClick && onClick()}
  >
    Clone Measure
  </button>
);
export const ShareAction = ({ measures, activeTab, onClick }: any) => {
  const options = activeTab === 1 ? ["Unshare"] : ["Share With", "Unshare"];
  return (
    <div>
      <button data-testid="share-action-btn" disabled={!measures?.length}>
        Share
      </button>
      {options.map((option: string) => (
        <button
          key={option}
          data-testid={`share-option-${option
            .replace(/\s+/g, "-")
            .toLowerCase()}`}
          onClick={() => onClick && onClick(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
};
export const TransferAction = ({ measures, onClick }: any) => (
  <button
    data-testid="transfer-action-btn"
    disabled={!measures?.length}
    onClick={() => onClick && onClick()}
  >
    Transfer
  </button>
);
