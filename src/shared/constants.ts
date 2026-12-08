export const ITEM_CATEGORIES = [
  'Water Bottle',
  'Keys',
  'Electronics',
  'ID & Wallet',
  'Bags & Apparel',
  'Books & Notes',
  'Accessories',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const RECOVERY_STATUSES = [
  'Pending',
  'Verification',
  'Approved',
  'Recovered',
] as const;

export type RecoveryStatus = (typeof RECOVERY_STATUSES)[number];

export const CLAIM_STATUSES = [
  'Verification',
  'Approved',
  'Rejected',
  'Recovered',
] as const;

export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CAMPUS_LOCATIONS = [
  'Science Library, 2nd Floor',
  'Main Library Reception',
  'Student Union Commons',
  'North Courtyard Benches',
  'Engineering Hall Atrium',
  'Campus Recreation Center',
  'Dining Commons East',
  'Humanities Lecture Wing',
] as const;

// Validation bounds synced verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  titleMin: 2,
  titleMax: 120,
  descriptionMin: 4,
  descriptionMax: 1000,
  locationMin: 2,
  locationMax: 160,
  colorMax: 60,
  brandMax: 80,
  featureMaxCount: 10,
  featureMaxLen: 80,
  promptMaxCount: 3,
  promptMaxLen: 200,
  privateDetailsMin: 2,
  privateDetailsMax: 1000,
  expectedAnswerMaxLen: 300,
  claimAnswerMaxLen: 400,
  additionalProofMax: 800,
  adminNotesMax: 500,
  imageUrlMax: 512,
  reporterNameMax: 80,
} as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'ksssimha144@gmail.com';
