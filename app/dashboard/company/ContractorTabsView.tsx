"use client";

import { useState } from "react";

import {
  CONTRACTOR_TABS,
  type ContractorField,
  type ContractorTabId,
} from "./edit/ContractorTabs";

type CompanyContractorValues =
  Record<ContractorField, string | null>;

export default function ContractorTabsView({
  company,
}: {
  company: CompanyContractorValues;
}) {
  const [activeTab, setActiveTab] =
    useState<ContractorTabId>("windowdoor");

  const currentTab =
    CONTRACTOR_TABS.find(
      (tab) => tab.id === activeTab
    ) ?? CONTRACTOR_TABS[0];

  return (
    <div>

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

      <div
        role="tabpanel"
        className="ppc-contractor-content"
      >
        {currentTab.fields.map((field) => (
          <div
            key={field.key}
            className={
              field.multiline
                ? "ppc-value-field ppc-field-full"
                : "ppc-value-field"
            }
          >
            <span>
              {field.label}
            </span>

            <p className="ppc-readonly-value">
              {company[field.key] || "—"}
            </p>
          </div>
        ))}
      </div>

    </div>
  );
}