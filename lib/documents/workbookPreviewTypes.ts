export type WorkbookValue = string | number | boolean | null;
export type WorkbookEdit = { worksheet: string; cell: string; value: WorkbookValue };
export type PreviewCell = {
  address: string; text: string; value: WorkbookValue; editable: boolean;
  rowSpan: number; colSpan: number; covered: boolean;
  bold: boolean; italic: boolean; fill?: string; color?: string;
  align?: "left" | "center" | "right"; fontSize?: number;
};
export type WorkbookPreview = {
  name: string; fingerprint: string; sheets: string[]; worksheet: string;
  rows: PreviewCell[][]; widths: number[]; heights: number[]; truncated: boolean;
};
