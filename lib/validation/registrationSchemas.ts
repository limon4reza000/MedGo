import { z } from "zod";

export const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;
// DGDA-sanctioned drug license formats, per docs/PHASE_1_FUNCTIONAL_SPECIFICATION.md
export const DRUG_LICENSE_REGEX = /^(DL-[A-Z]{3,4}-\d{4}-\d{3,6}|DGDA-PH-\d{3,6}|DA-\d{3,6})$/i;

export const PharmacyRegistrationSchema = z.object({
  tradeName: z.string().trim().min(3, "Pharmacy/Shop name is required (min 3 characters)"),
  businessType: z.string().trim().min(1).optional(),
  address: z.string().trim().min(5, "Full business address is required"),
  district: z.string().trim().min(2),
  upazila: z.string().trim().min(1).optional(),
  postalCode: z.string().trim().min(2).optional(),

  ownerName: z.string().trim().min(3, "Owner's full name is required"),
  ownerPhone: z.string().trim().regex(BD_PHONE_REGEX, "Enter a valid 11-digit Bangladeshi mobile number"),
  ownerEmail: z.string().trim().email("A valid email address is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),

  drugLicenseNo: z.string().trim().regex(DRUG_LICENSE_REGEX, "Enter a valid DGDA drug license number"),
  tradeLicenseNo: z.string().trim().min(4, "Trade license number is required"),
  tinNumber: z.string().trim().min(4, "TIN/e-TIN certificate number is required"),

  latitude: z.number().optional(),
  longitude: z.number().optional(),
  logoUrl: z.string().url().optional(),
});
export type PharmacyRegistrationInput = z.infer<typeof PharmacyRegistrationSchema>;

export const CompanyRegistrationSchema = z.object({
  name: z.string().trim().min(3, "Official company name is required"),
  businessType: z.string().trim().min(1).optional(),
  address: z.string().trim().min(5, "Company business address is required"),
  district: z.string().trim().min(2),
  upazila: z.string().trim().min(1).optional(),

  adminFullName: z.string().trim().min(3, "Administrator full name is required"),
  adminEmail: z.string().trim().email("A valid official email address is required"),
  adminPhone: z.string().trim().regex(BD_PHONE_REGEX).optional(),
  password: z.string().min(8, "Password must be at least 8 characters"),

  tradeLicenseNo: z.string().trim().min(4, "Trade license number is required"),
  tinNumber: z.string().trim().min(4, "TIN/e-TIN certificate number is required"),
});
export type CompanyRegistrationInput = z.infer<typeof CompanyRegistrationSchema>;

export const DepotRegistrationSchema = z.object({
  name: z.string().trim().min(3, "Depot name is required"),
  managerFullName: z.string().trim().min(3, "Depot manager name is required"),
  contactNo: z.string().trim().regex(BD_PHONE_REGEX, "Enter a valid 11-digit Bangladeshi mobile number"),
  contactEmail: z.string().trim().email("A valid email address is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),

  address: z.string().trim().min(5, "Full address is required"),
  region: z.string().trim().min(2),
  district: z.string().trim().min(2).optional(),
  upazila: z.string().trim().min(1).optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),

  tradeLicenseNo: z.string().trim().min(4).optional(),
  tinNumber: z.string().trim().min(4).optional(),
});
export type DepotRegistrationInput = z.infer<typeof DepotRegistrationSchema>;
