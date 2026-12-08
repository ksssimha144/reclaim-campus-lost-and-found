import type { ClaimStatus, ItemCategory, RecoveryStatus } from '../shared/constants.ts';

export type NavView =
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'matches'
  | 'admin';

export interface CampusItem {
  id: string;
  type: 'lost' | 'found';
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  date: string;
  imageUrl: string;
  color: string;
  brand: string;
  features: string[];
  analyzedByAi: boolean;
  verificationPrompts: string[];
  status: RecoveryStatus;
  visibility: 'campus';
  reporterUid: string;
  reporterName: string;
  isDemo: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PrivateOwnershipRecord {
  ownerUid: string;
  privateDetails: string;
  expectedAnswers: string[];
}

export interface ItemMatch {
  id: string;
  lostItemId: string;
  foundItemId: string;
  matchScore: number;
  reasons: string[];
  status: RecoveryStatus;
  visibility: 'campus';
  createdByUid: string;
  isDemo: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface VerificationClaim {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  claimantUid: string;
  claimantName: string;
  answers: string[];
  additionalProof: string;
  status: ClaimStatus;
  adminNotes: string;
  reviewedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AiVisionAnalysis {
  suggestedTitle: string;
  category: ItemCategory;
  color: string;
  brand: string;
  features: string[];
  description: string;
  suggestedVerificationPrompts: string[];
}

export interface LostItemFormInput {
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  date: string;
  imageUrl: string;
  color: string;
  brand: string;
  features: string[];
  analyzedByAi: boolean;
  verificationPrompts: string[];
  privateDetails: string;
  expectedAnswers: string[];
}

export interface FoundItemFormInput {
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  date: string;
  imageUrl: string;
  color: string;
  brand: string;
  features: string[];
  analyzedByAi: boolean;
}
