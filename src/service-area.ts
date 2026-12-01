// Service area: Los Angeles County, checked by ZIP code.
// Bookings from anywhere are accepted; ZIPs outside the county, or on its border, are flagged for the team.

import { LA_COUNTY_ZIP_LIST, LA_BORDER_ZIP_LIST } from "./la-zips";

const LA = new Set(LA_COUNTY_ZIP_LIST);
const BORDER = new Set(LA_BORDER_ZIP_LIST);

export type ServiceArea = "la" | "border" | "outside";

export const ZIP_RE = /^\d{5}$/;

export function serviceArea(zip: string): ServiceArea {
  const z = String(zip ?? "").trim().slice(0, 5);
  if (LA.has(z)) return "la";
  if (BORDER.has(z)) return "border";
  return "outside";
}

/** Team facing flag text, or "" when the ZIP is inside LA County. */
export function serviceAreaFlag(area: string | null | undefined): string {
  if (area === "outside") return "Outside LA County: verify location and travel";
  if (area === "border") return "ZIP crosses the LA County line: verify address";
  return "";
}

/** Client facing note shown in the survey, or "" inside LA County. */
export function serviceAreaNote(area: string): string {
  if (area === "outside") return "This ZIP looks outside Los Angeles County, where we usually cater. You can still send your request. We will confirm availability and any travel fee.";
  if (area === "border") return "This ZIP crosses the Los Angeles County line. You can still send your request. We will confirm your address is in our service area.";
  return "";
}
