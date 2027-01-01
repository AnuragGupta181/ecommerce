import { z } from "zod";
import { isValidGstin, PAN } from "./gst-identity.js";

/** Basis points (500 = 5%); the service checks it is one of Settings.gstRatesBps. */
export const gstRateSchema = z.number().int().min(0).max(10_000);
export const hsnSchema = z.string().trim().regex(/^\d{4,8}$/, "HSN is 4 to 8 digits");

export const gstinSchema = z.string().trim().toUpperCase().refine(isValidGstin, "Check the GSTIN: 15 characters, like 09ABCDE1234F1Z5");
export const panSchema = z.string().trim().toUpperCase().regex(PAN, "PAN looks like ABCDE1234F");
/** Issued by the GST portal; only the character set is checked here. */
export const gstEnrolmentSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8,20}$/, "Copy the enrolment number from the GST portal: letters and digits only");
