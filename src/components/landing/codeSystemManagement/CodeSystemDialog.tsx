import React from "react";
import { MadieDialog, TextField } from "@madie/madie-design-system/dist/react";
import { Box, Checkbox, FormControlLabel, Typography } from "@mui/material";
import { useFormik } from "formik";

interface NewCodeSystemFormData {
  title: string;
  name: string;
  fhirVersion: string;
  vsacVersion: string;
  fullUrl: string;
  oid: string;
  isLatestVersion: boolean;
  isInVsac: boolean;
}

interface CodeSystemDialogProps {
  open: boolean;
  initialCodeSystemData: NewCodeSystemFormData;
  onClose: () => void;
  onSave: (formData: NewCodeSystemFormData) => Promise<void>;
  title?: string;
  saveButtonText?: string;
}

const CodeSystemDialog = ({
  open,
  initialCodeSystemData: initialFormData,
  onClose,
  onSave,
  title = "Add New Code System Data",
  saveButtonText = "Save",
}: CodeSystemDialogProps) => {
  const formik = useFormik<NewCodeSystemFormData>({
    initialValues: initialFormData,
    enableReinitialize: true,
    validateOnMount: true,
    validate: (values) => {
      const errors: Partial<Record<keyof NewCodeSystemFormData, string>> = {};

      if (!values.name.trim()) {
        errors.name = "Name is required.";
      }
      if (!values.fhirVersion.trim()) {
        errors.fhirVersion = "FHIR Version is required.";
      }
      if (!values.fullUrl.trim()) {
        errors.fullUrl = "Full URL is required.";
      }
      if (!values.oid.trim()) {
        errors.oid = "OID is required. Enter N/A if the OID is not available.";
      }

      return errors;
    },
    onSubmit: async (values, { setSubmitting }) => {
      try {
        await onSave(values);
      } finally {
        setSubmitting(false);
      }
    },
  });

  const formRowSx = {
    marginTop: "16px",
  };

  return (
    <MadieDialog
      form
      title={title}
      dialogProps={{
        id: "add-code-system-dialog",
        open,
        onClose,
        onSubmit: formik.handleSubmit,
      }}
      cancelButtonProps={{
        variant: "secondary",
        cancelText: "Cancel",
        "data-testid": "add-code-system-cancel-button",
      }}
      continueButtonProps={{
        variant: "cyan",
        type: "submit",
        continueText: saveButtonText,
        "data-testid": "add-code-system-save-button",
        disabled:
          formik.isSubmitting ||
          !formik.dirty ||
          !formik.values.name.trim() ||
          !formik.values.fhirVersion.trim() ||
          !formik.values.fullUrl.trim() ||
          !formik.values.oid.trim(),
      }}
    >
      <div
        style={{
          marginTop: 5,
          display: "flex",
          flexDirection: "row",
          justifyContent: "flex-end",
        }}
      >
        <Typography
          style={{ fontSize: 14, fontWeight: 300, fontFamily: "Rubik" }}
        >
          <span
            style={{
              color: "rgb(174, 28, 28)",
              marginRight: 3,
              fontWeight: 400,
            }}
          >
            *
          </span>
          Indicates required field
        </Typography>
      </div>

      <Box sx={formRowSx}>
        <TextField
          {...formik.getFieldProps("name")}
          required
          label="Name (Machine Readable)"
          id="add-code-system-name"
          data-testid="add-code-system-name"
          inputProps={{
            "data-testid": "add-code-system-name-input",
            "aria-required": true,
          }}
          placeholder="Enter Name"
          size="small"
          error={formik.touched.name && Boolean(formik.errors.name)}
          helperText={formik.touched.name && formik.errors.name}
          recommendation="Utilized in CQL Builder and test case Builder"
        />
      </Box>

      <Box sx={formRowSx}>
        <TextField
          {...formik.getFieldProps("title")}
          label="Title (Human Readable)"
          id="add-code-system-title"
          data-testid="add-code-system-title"
          inputProps={{
            "data-testid": "add-code-system-title-input",
          }}
          placeholder="Enter Title"
          size="small"
          recommendation="Title optional and not utilized in MADiE"
        />
      </Box>

      <Box sx={formRowSx}>
        <TextField
          {...formik.getFieldProps("fullUrl")}
          required
          label="Full URL"
          id="add-code-system-full-url"
          data-testid="add-code-system-full-url"
          inputProps={{
            "data-testid": "add-code-system-full-url-input",
            "aria-required": true,
          }}
          placeholder="Enter Full URL"
          size="small"
          error={formik.touched.fullUrl && Boolean(formik.errors.fullUrl)}
          helperText={formik.touched.fullUrl && formik.errors.fullUrl}
        />
      </Box>

      <Box sx={formRowSx}>
        <TextField
          {...formik.getFieldProps("fhirVersion")}
          required
          label="FHIR Version"
          id="add-code-system-fhir-version"
          data-testid="add-code-system-fhir-version"
          inputProps={{
            "data-testid": "add-code-system-fhir-version-input",
            "aria-required": true,
          }}
          placeholder="Enter FHIR Version"
          size="small"
          error={
            formik.touched.fhirVersion && Boolean(formik.errors.fhirVersion)
          }
          helperText={formik.touched.fhirVersion && formik.errors.fhirVersion}
        />
      </Box>

      <Box sx={formRowSx}>
        <TextField
          {...formik.getFieldProps("oid")}
          required
          label="OID"
          id="add-code-system-oid"
          data-testid="add-code-system-oid"
          inputProps={{
            "data-testid": "add-code-system-oid-input",
            "aria-required": true,
          }}
          placeholder="Enter OID"
          size="small"
          error={formik.touched.oid && Boolean(formik.errors.oid)}
          helperText={formik.touched.oid && formik.errors.oid}
          recommendation="Enter the OID in the format urn:oid:[OID]. If an OID does not exist for the code system, enter N/A."
        />
      </Box>

      <Box sx={formRowSx}>
        <FormControlLabel
          control={
            <Checkbox
              data-testid="add-code-system-vsac-checkbox"
              id="add-code-system-vsac-checkbox"
              name="isInVsac"
              checked={formik.values.isInVsac}
              onChange={(e) => {
                formik.setFieldValue("isInVsac", e.target.checked);
              }}
              slotProps={{
                input: {
                  "aria-label": "Available in VSAC",
                },
              }}
            />
          }
          label={
            <Box>
              <span>In VSAC?</span>
              <Typography
                component="span"
                sx={{ display: "block", fontSize: 12, marginTop: "4px" }}
              >
                Check this box if the code system can be found in VSAC.
              </Typography>
            </Box>
          }
        />
        <TextField
          {...formik.getFieldProps("vsacVersion")}
          label="VSAC Version"
          id="add-code-system-vsac-version"
          data-testid="add-code-system-vsac-version"
          inputProps={{
            "data-testid": "add-code-system-vsac-version-input",
          }}
          placeholder="Enter VSAC Version"
          size="small"
          disabled={!formik.values.isInVsac}
          recommendation="VSAC Version is required if codesystem is found in VSAC"
        />
      </Box>

      <Box sx={formRowSx}>
        <FormControlLabel
          control={
            <Checkbox
              data-testid="add-code-system-latest-checkbox"
              id="add-code-system-latest-checkbox"
              name="isLatestVersion"
              checked={formik.values.isLatestVersion}
              onChange={(e) => {
                formik.setFieldValue("isLatestVersion", e.target.checked);
              }}
              slotProps={{
                input: {
                  "aria-label": "Latest Version",
                },
              }}
            />
          }
          label={
            <Box>
              <span>Latest?</span>
              <Typography
                component="span"
                sx={{ display: "block", fontSize: 12, marginTop: "4px" }}
              >
                Selecting Latest identifies this record as the latest version of
                the code system. When saved, other versions of the same code
                system will no longer be identified as Latest.
              </Typography>
            </Box>
          }
        />
      </Box>
    </MadieDialog>
  );
};

export type { NewCodeSystemFormData };
export default CodeSystemDialog;
