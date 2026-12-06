import type { Company, Job } from "@prisma/client";
import { parseLegalDescription } from "@/lib/utils/parseLegalDescription";

export type DocumentValue = string | number | boolean | null;
export function canonicalData(job: Job, company: Company): Record<string, DocumentValue> {
  const join = (...values: (string | null)[]) => values.filter(Boolean).join(", ");
  const customerAddress = join(job.customerAddress, job.customerCity, job.customerState, job.customerZip);
  const companyAddress = join(company.addressStreet, company.addressCity, company.addressState, company.addressZip) || company.address;
  const legal = parseLegalDescription(job.legalDescription ?? "");
  const phone = (job.customerPhone ?? "").replace(/\D/g, "");
  const folio = (job.taxFolioNumber ?? "").split(/[-\s/]+/).filter(Boolean);
  return {
    customer_name: job.customerName, customer_phone: job.customerPhone, customer_email: job.customerEmail,
    customer_phone1: phone.length === 10 ? phone.slice(0, 3) : null,
    customer_phone2: phone.length === 10 ? `${phone.slice(3, 6)}-${phone.slice(6)}` : null,
    customer_address_street: job.customerAddress, customer_address_city: job.customerCity,
    customer_address_state: job.customerState, customer_address_zip: job.customerZip,
    customer_address_full: customerAddress, customer_address_city_state_zip: join(job.customerCity, job.customerState, job.customerZip),
    customer_address_city_zip: join(job.customerCity, job.customerZip), customer_name_address: join(job.customerName, customerAddress),
    customer_tax_folio: job.taxFolioNumber, legal_description: job.legalDescription,
    ...Object.fromEntries(Array.from({length: 20}, (_, i) => [`customer_tax_folio${i+1}`, folio[i] ?? null])),
    lot: legal.lot ?? job.lotNumber ?? null, block: legal.block ?? job.blockNumber ?? null, bldg: legal.building ?? job.buildingNumber ?? null,
    unit: legal.unit ?? job.unitNumber ?? null, tract: legal.tract ?? null, parcel: legal.parcel ?? null,
    sec: legal.section ?? null, twp: legal.township ?? null, rng: legal.range ?? null, folio: legal.folio ?? null,
    subdivision: job.subdivision, municipality: job.municipality, year_built: job.yearBuilt,
    job_number: job.jobNumber, crm_number: job.crmNumber, job_type: job.jobTypes.join(", "), job_price: job.jobValue,
    desc_of_improv: job.description || company.descOfImprov, desc_of_improvement: job.description || company.descOfImprov,
    roofing_job_price: job.roofingJobValue, mech_job_price: job.mechanicalJobValue, elec_job_price: job.electricJobValue,
    roofing_desc_of_improv: job.roofingDescOfImprov || company.roofingDescOfImprov,
    mech_desc_of_improv: job.mechanicalDescOfImprov || company.mechanicalDescOfImprov,
    elec_desc_of_improv: job.electricDescOfImprov || company.electricDescOfImprov,
    company_name: company.name, company_license: company.licenseNumber, company_tax_id: company.businessTaxReceipt,
    qualifier_name: company.qualifierName, company_phone: company.phone, company_email: company.email,
    company_address_street: company.addressStreet, company_address_city: company.addressCity,
    company_address_state: company.addressState, company_address_zip: company.addressZip, company_address_full: companyAddress,
    company_address_city_state_zip: join(company.addressCity, company.addressState, company.addressZip),
    company_name_address: join(company.name, companyAddress), company_contact_full: join(company.name, companyAddress, company.phone),
    company_contact: company.companyContactName, cc_name: company.companyContactName, cc_phone: company.companyContactPhone, cc_email: company.companyContactEmail,
    roofing_license_number: company.roofingLicenseNumber, roofing_qualifier_name: company.roofingQualifierName,
    roofing_business_tax_receipt: company.roofingBusinessTaxReceipt,
    mech_license_number: company.mechanicalLicenseNumber, mech_qualifier_name: company.mechanicalQualifierName,
    elec_license_number: company.electricLicenseNumber, elec_qualifier_name: company.electricQualifierName,
  };
}
// Generate the key catalogue from the same function with empty typed records, avoiding duplicate lists.
export const canonicalKeys = Object.keys(canonicalData({jobTypes: []} as unknown as Job, {} as Company)).sort();
