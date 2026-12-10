export interface ParsedPAData {
    ownerName?: string;
    municipality?: string;
    yearBuilt?: number;
    addressWarning?: string;
    sketchWarning?: string;
    mailingAddress?: string;
    folio?: string;
    legalDescription?: string;
    street?: string;
    city?: string;
    zip?: string;
    siteAddress?: string;
    imageUrl?: string;
    sketchPath?: string;
    parcelPhotoPath?: string | null;
  }

/** Expected non-successful search outcomes that must never persist PA data. */
export type PaManualNotice = {
  status: "confidential" | "not_found";
  propertyUrl: string;
  county: string;
};
