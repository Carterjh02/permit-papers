import { prisma } from "@/lib/prisma";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/auth-options";

import { redirect } from "next/navigation";
import Image from "next/image";

import {
  Building2,
  MapPin,
  Users,
  HardHat,
  ImageIcon,
  FileText,
  CalendarDays,
} from "lucide-react";

import ContractorTabsView from "./ContractorTabsView";

import {
  CompanyHero,
  CompanyCard,
  CompanyValue,
} from "./CompanyUI";

// ============================================================
// PAGE
// ============================================================

export default async function CompanyInfoPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  const user = session.user;

  const companyId =
    user.role === "master"
      ? user.activeCompanyId
      : user.companyId;

  if (!companyId) {
    return (
      <div className="p-8">
        No active company selected.
      </div>
    );
  }

  // ==========================================================
  // COMPANY RECORD
  // ==========================================================

  const company = await prisma.company.findUnique({
    where: {
      id: companyId,
    },
  });

  if (!company) {
    return (
      <div className="p-8">
        Company not found.
      </div>
    );
  }

  const canEdit =
    user.role === "admin" ||
    user.role === "master";

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="ppc">

      <CompanyHero canEdit={canEdit} />

      <div className="ppc-page-grid">

        {/* LEFT COLUMN */}

        <div className="ppc-main-column">

          <CompanyCard
            title="Company Info"
            icon={Building2}
            id="company-info-overview"
          >

            <div className="ppc-fields-grid">

              <CompanyValue
                label="Company Name"
                value={company.name}
                className="ppc-field-full"
              />

              <CompanyValue
                label="Company Code"
                value={company.companyCode}
              />

              <CompanyValue
                label="Business Tax Receipt"
                value={company.businessTaxReceipt}
              />

              <CompanyValue
                label="Email"
                value={company.email}
              />

              <CompanyValue
                label="Phone"
                value={company.phone}
              />

              <CompanyValue
                label="Website"
                value={company.website}
                className="ppc-field-full"
              />

            </div>

          </CompanyCard>

          {/* ADDRESS */}

          <CompanyCard
            title="Address Info"
            icon={MapPin}
          >

            <div className="ppc-fields-grid">

              <CompanyValue
                label="Street Address"
                value={
                  company.addressStreet ||
                  company.address
                }
                className="ppc-field-full"
              />

              <CompanyValue
                label="City"
                value={company.addressCity}
              />

              <CompanyValue
                label="State"
                value={company.addressState}
              />

              <CompanyValue
                label="ZIP"
                value={company.addressZip}
              />

            </div>

          </CompanyCard>

          {/* COMPANY CONTACT */}

          <CompanyCard
            title="Company Contact"
            icon={Users}
          >

            <div className="ppc-fields-grid">

              <CompanyValue
                label="Contact Name"
                value={company.companyContactName}
              />

              <CompanyValue
                label="Contact Phone"
                value={company.companyContactPhone}
              />

              <CompanyValue
                label="Contact Email"
                value={company.companyContactEmail}
                className="ppc-field-full"
              />

            </div>

          </CompanyCard>

          {/* CONTRACTOR INFORMATION */}

          <CompanyCard
            title="Contractor Info"
            icon={HardHat}
          >

            <ContractorTabsView
              company={company}
            />

          </CompanyCard>

        </div>

        {/* RIGHT COLUMN */}

        <div className="ppc-side-column">

          {/* COMPANY ASSETS */}

          <CompanyCard
            title="Company Assets"
            icon={ImageIcon}
          >

            <div className="ppc-form-field">

              <span>
                Company Logo
              </span>

              {company.logoUrl ? (
                <div className="ppc-current-logo">

                  <Image
                    src={company.logoUrl}
                    alt={`${company.name} logo`}
                    width={200}
                    height={100}
                    unoptimized
                    className="max-h-24 w-auto object-contain"
                  />

                </div>
              ) : (
                <div className="ppc-documents-empty">

                  <ImageIcon size={34} />

                  <p>
                    No company logo uploaded.
                  </p>

                </div>
              )}

            </div>

          </CompanyCard>

          {/* COMPANY DOCUMENTS */}

          <CompanyCard
            title="Company Documents"
            icon={FileText}
          >

            <div className="ppc-documents-empty">

              <FileText size={34} />

              <strong>
                Company Documents
              </strong>

              <p>
                Document requests and uploads
                are not yet displayed here.
              </p>

            </div>

          </CompanyCard>

          {/* RECORD DETAILS */}

          <CompanyCard
            title="Record Details"
            icon={CalendarDays}
          >

            <div className="ppc-record-details">

              <div>
                <span>
                  Created At
                </span>

                <strong>
                  {company.createdAt.toLocaleDateString()}
                </strong>
              </div>

              <div>
                <span>
                  Updated At
                </span>

                <strong>
                  {company.updatedAt.toLocaleDateString()}
                </strong>
              </div>

            </div>

          </CompanyCard>

        </div>

      </div>

    </div>
  );
}