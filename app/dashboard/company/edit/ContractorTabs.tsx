"use client";

import { useState } from "react";

// ============================================================
// CONTRACTOR CONFIGURATION
// ============================================================

export const CONTRACTOR_TABS = [
  {
    id: "windowdoor",
    label: "Window / Door Contractor",
    fields: [
      {
        key: "licenseNumber",
        label: "License Number",
        multiline: false,
      },
      {
        key: "qualifierName",
        label: "Qualifier Name",
        multiline: false,
      },
      {
        key: "descOfImprov",
        label: "Description of Improvement",
        multiline: true,
      },
    ],
  },
  {
    id: "roofing",
    label: "Roofing Contractor",
    fields: [
      {
        key: "roofingLicenseNumber",
        label: "License Number",
        multiline: false,
      },
      {
        key: "roofingQualifierName",
        label: "Qualifier Name",
        multiline: false,
      },
      {
        key: "roofingBusinessTaxReceipt",
        label: "Business Tax Receipt",
        multiline: false,
      },
      {
        key: "roofingDescOfImprov",
        label: "Description of Improvement",
        multiline: true,
      },
    ],
  },
  {
    id: "mechanical",
    label: "Mechanical Contractor",
    fields: [
      {
        key: "mechanicalLicenseNumber",
        label: "License Number",
        multiline: false,
      },
      {
        key: "mechanicalQualifierName",
        label: "Qualifier Name",
        multiline: false,
      },
      {
        key: "mechanicalDescOfImprov",
        label: "Description of Improvement",
        multiline: true,
      },
    ],
  },
  {
    id: "electric",
    label: "Electrical Contractor",
    fields: [
      {
        key: "electricLicenseNumber",
        label: "License Number",
        multiline: false,
      },
      {
        key: "electricQualifierName",
        label: "Qualifier Name",
        multiline: false,
      },
      {
        key: "electricDescOfImprov",
        label: "Description of Improvement",
        multiline: true,
      },
    ],
  },
] as const;

export type ContractorTabId =
  (typeof CONTRACTOR_TABS)[number]["id"];

export type ContractorField =
  (typeof CONTRACTOR_TABS)[number]["fields"][number]["key"];

export type ContractorValues =
  Record<ContractorField, string>;

// ============================================================
// COMPONENT
// ============================================================

interface ContractorTabsProps {
  formData: ContractorValues;

  onChange: (
    field: ContractorField,
    value: string
  ) => void;
}

export default function ContractorTabs({
  formData,
  onChange,
}: ContractorTabsProps) {
  const [activeTab, setActiveTab] =
    useState<ContractorTabId>("windowdoor");

  const currentTab =
    CONTRACTOR_TABS.find(
      (tab) => tab.id === activeTab
    ) ?? CONTRACTOR_TABS[0];

  return (
    <div>

      {/* TAB NAVIGATION */}

      <div
        role="tablist"
        aria-label="Contractor categories"
        className="ppc-contractor-tabs"
      >
        {CONTRACTOR_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={
              activeTab === tab.id
                ? "ppc-contractor-tab ppc-contractor-tab-active"
                : "ppc-contractor-tab"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ACTIVE TAB CONTENT */}

      <div
        role="tabpanel"
        className="ppc-contractor-content"
      >
        {currentTab.fields.map((field) => {
          const value = formData[field.key];

          return (
            <div
              key={field.key}
              className={
                field.multiline
                  ? "ppc-form-field ppc-field-full"
                  : "ppc-form-field"
              }
            >
              <label htmlFor={`contractor-${field.key}`}>
                {field.label}
              </label>

              {field.multiline ? (
                <textarea
                  id={`contractor-${field.key}`}
                  name={field.key}
                  value={value}
                  rows={2}
                  onChange={(event) =>
                    onChange(
                      field.key,
                      event.target.value
                    )
                  }
                  className="ppc-input ppc-textarea"
                  placeholder="Enter description of improvement"
                />
              ) : (
                <input
                  id={`contractor-${field.key}`}
                  name={field.key}
                  type="text"
                  value={value}
                  onChange={(event) =>
                    onChange(
                      field.key,
                      event.target.value
                    )
                  }
                  className="ppc-input"
                  placeholder={`Enter ${field.label.toLowerCase()}`}
                />
              )}
            </div>
          );
        })}
      </div>

    </div>
  );
}