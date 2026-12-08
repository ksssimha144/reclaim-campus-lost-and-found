import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { buildDemoSeedData } from '../data/demoData.ts';
import { OperationType, db, handleFirestoreError } from '../lib/firebase.ts';
import { FIELD_LIMITS } from '../shared/constants.ts';
import { computeItemMatch } from '../shared/matching.ts';
import type {
  CampusItem,
  FoundItemFormInput,
  ItemMatch,
  LostItemFormInput,
  PrivateOwnershipRecord,
  VerificationClaim,
} from '../types/reclaim.ts';

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}-${randomPart}`;
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeStringArray(arr: string[], maxCount: number, maxLen: number): string[] {
  return arr
    .map((entry) => clampString(entry, maxLen))
    .filter((entry) => entry.length > 0)
    .slice(0, maxCount);
}

function mapItemDoc(id: string, data: Record<string, unknown>): CampusItem {
  return {
    id,
    type: data.type === 'found' ? 'found' : 'lost',
    title: String(data.title ?? ''),
    category: (data.category as CampusItem['category']) ?? 'Other',
    description: String(data.description ?? ''),
    location: String(data.location ?? ''),
    date: String(data.date ?? ''),
    imageUrl: String(data.imageUrl ?? ''),
    color: String(data.color ?? ''),
    brand: String(data.brand ?? ''),
    features: Array.isArray(data.features) ? data.features.map(String) : [],
    analyzedByAi: Boolean(data.analyzedByAi),
    verificationPrompts: Array.isArray(data.verificationPrompts)
      ? data.verificationPrompts.map(String)
      : [],
    status: (data.status as CampusItem['status']) ?? 'Pending',
    visibility: 'campus',
    reporterUid: String(data.reporterUid ?? ''),
    reporterName: String(data.reporterName ?? 'Campus User'),
    isDemo: Boolean(data.isDemo),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapMatchDoc(id: string, data: Record<string, unknown>): ItemMatch {
  return {
    id,
    lostItemId: String(data.lostItemId ?? ''),
    foundItemId: String(data.foundItemId ?? ''),
    matchScore: Number(data.matchScore ?? 0),
    reasons: Array.isArray(data.reasons) ? data.reasons.map(String) : [],
    status: (data.status as ItemMatch['status']) ?? 'Pending',
    visibility: 'campus',
    createdByUid: String(data.createdByUid ?? ''),
    isDemo: Boolean(data.isDemo),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapClaimDoc(id: string, data: Record<string, unknown>): VerificationClaim {
  return {
    id,
    matchId: String(data.matchId ?? ''),
    lostItemId: String(data.lostItemId ?? ''),
    foundItemId: String(data.foundItemId ?? ''),
    claimantUid: String(data.claimantUid ?? ''),
    claimantName: String(data.claimantName ?? 'Claimant'),
    answers: Array.isArray(data.answers) ? data.answers.map(String) : [],
    additionalProof: String(data.additionalProof ?? ''),
    status: (data.status as VerificationClaim['status']) ?? 'Verification',
    adminNotes: String(data.adminNotes ?? ''),
    reviewedByUid: String(data.reviewedByUid ?? ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

/**
 * Guarded one-time demo seed via meta/seed sentinel doc (9 docs total, strictly <= 10).
 */
export async function ensureDemoDataSeeded(user: User): Promise<boolean> {
  const seedDocPath = 'meta/seed';
  try {
    const seedRef = doc(db, 'meta', 'seed');
    const existingSeed = await getDoc(seedRef);
    if (existingSeed.exists()) {
      return false;
    }

    const reporterName = clampString(
      user.displayName || user.email?.split('@')[0] || 'Campus Reporter',
      FIELD_LIMITS.reporterNameMax
    );
    const { items, privateOwnershipRecords, matches } = buildDemoSeedData(
      user.uid,
      reporterName
    );

    const batch = writeBatch(db);
    const ts = serverTimestamp();

    for (const item of items) {
      batch.set(doc(db, 'items', item.id), {
        type: item.type,
        title: clampString(item.title, FIELD_LIMITS.titleMax),
        category: item.category,
        description: clampString(item.description, FIELD_LIMITS.descriptionMax),
        location: clampString(item.location, FIELD_LIMITS.locationMax),
        date: item.date,
        imageUrl: clampString(item.imageUrl, FIELD_LIMITS.imageUrlMax),
        color: clampString(item.color, FIELD_LIMITS.colorMax),
        brand: clampString(item.brand, FIELD_LIMITS.brandMax),
        features: sanitizeStringArray(
          item.features,
          FIELD_LIMITS.featureMaxCount,
          FIELD_LIMITS.featureMaxLen
        ),
        analyzedByAi: item.analyzedByAi,
        verificationPrompts: sanitizeStringArray(
          item.verificationPrompts,
          FIELD_LIMITS.promptMaxCount,
          FIELD_LIMITS.promptMaxLen
        ),
        status: 'Pending',
        visibility: 'campus',
        reporterUid: user.uid,
        reporterName: clampString(item.reporterName, FIELD_LIMITS.reporterNameMax),
        isDemo: true,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    for (const priv of privateOwnershipRecords) {
      batch.set(doc(db, 'items', priv.itemId, 'private', 'ownership'), {
        ownerUid: user.uid,
        privateDetails: clampString(priv.privateDetails, FIELD_LIMITS.privateDetailsMax),
        expectedAnswers: sanitizeStringArray(
          priv.expectedAnswers,
          FIELD_LIMITS.promptMaxCount,
          FIELD_LIMITS.expectedAnswerMaxLen
        ),
        createdAt: ts,
        updatedAt: ts,
      });
    }

    for (const m of matches) {
      batch.set(doc(db, 'matches', m.id), {
        lostItemId: m.lostItemId,
        foundItemId: m.foundItemId,
        matchScore: m.matchScore,
        reasons: sanitizeStringArray(m.reasons, 8, 200),
        status: 'Pending',
        visibility: 'campus',
        createdByUid: user.uid,
        isDemo: true,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    batch.set(seedRef, {
      seeded: true,
      seededByUid: user.uid,
      createdAt: ts,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, seedDocPath);
  }
}

export async function fetchCampusCatalog(): Promise<{
  items: CampusItem[];
  matches: ItemMatch[];
}> {
  let items: CampusItem[] = [];
  let matches: ItemMatch[] = [];

  try {
    const itemsQuery = query(
      collection(db, 'items'),
      where('visibility', '==', 'campus'),
      limit(100)
    );
    const itemsSnap = await getDocs(itemsQuery);
    items = itemsSnap.docs
      .map((d) => mapItemDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'items');
  }

  try {
    const matchesQuery = query(
      collection(db, 'matches'),
      where('visibility', '==', 'campus'),
      limit(100)
    );
    const matchesSnap = await getDocs(matchesQuery);
    matches = matchesSnap.docs
      .map((d) => mapMatchDoc(d.id, d.data()))
      .sort((a, b) => b.matchScore - a.matchScore || b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }

  return { items, matches };
}

export async function fetchClaimsForUser(
  uid: string,
  isAdmin: boolean
): Promise<VerificationClaim[]> {
  try {
    const claimsQuery = isAdmin
      ? query(collection(db, 'claims'), limit(100))
      : query(
          collection(db, 'claims'),
          where('claimantUid', '==', uid),
          limit(50)
        );
    const snap = await getDocs(claimsQuery);
    return snap.docs
      .map((d) => mapClaimDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'claims');
  }
}

export async function checkUserAdminRecord(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function submitLostItemReport(
  input: LostItemFormInput,
  user: User,
  existingFoundItems: CampusItem[]
): Promise<{ itemId: string; newMatchCount: number }> {
  const itemId = generateSafeId('lost');
  const reporterName = clampString(
    user.displayName || user.email?.split('@')[0] || 'Campus User',
    FIELD_LIMITS.reporterNameMax
  );

  const prompts = sanitizeStringArray(
    input.verificationPrompts.length > 0
      ? input.verificationPrompts
      : ['Describe a hidden mark, sticker, or unique detail only the owner would know.'],
    FIELD_LIMITS.promptMaxCount,
    FIELD_LIMITS.promptMaxLen
  );

  const features = sanitizeStringArray(
    input.features,
    FIELD_LIMITS.featureMaxCount,
    FIELD_LIMITS.featureMaxLen
  );

  const expectedAnswers = sanitizeStringArray(
    input.expectedAnswers,
    FIELD_LIMITS.promptMaxCount,
    FIELD_LIMITS.expectedAnswerMaxLen
  );

  const publicItem: CampusItem = {
    id: itemId,
    type: 'lost',
    title: clampString(input.title, FIELD_LIMITS.titleMax),
    category: input.category,
    description: clampString(input.description, FIELD_LIMITS.descriptionMax),
    location: clampString(input.location, FIELD_LIMITS.locationMax),
    date: input.date,
    imageUrl: clampString(input.imageUrl, FIELD_LIMITS.imageUrlMax),
    color: clampString(input.color, FIELD_LIMITS.colorMax),
    brand: clampString(input.brand, FIELD_LIMITS.brandMax),
    features,
    analyzedByAi: input.analyzedByAi,
    verificationPrompts: prompts,
    status: 'Pending',
    visibility: 'campus',
    reporterUid: user.uid,
    reporterName,
    isDemo: false,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  try {
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    batch.set(doc(db, 'items', itemId), {
      type: publicItem.type,
      title: publicItem.title,
      category: publicItem.category,
      description: publicItem.description,
      location: publicItem.location,
      date: publicItem.date,
      imageUrl: publicItem.imageUrl,
      color: publicItem.color,
      brand: publicItem.brand,
      features: publicItem.features,
      analyzedByAi: publicItem.analyzedByAi,
      verificationPrompts: publicItem.verificationPrompts,
      status: 'Pending',
      visibility: 'campus',
      reporterUid: user.uid,
      reporterName,
      isDemo: false,
      createdAt: ts,
      updatedAt: ts,
    });

    // Strictly isolated private ownership document (never readable by other claimants)
    batch.set(doc(db, 'items', itemId, 'private', 'ownership'), {
      ownerUid: user.uid,
      privateDetails: clampString(input.privateDetails, FIELD_LIMITS.privateDetailsMax),
      expectedAnswers,
      createdAt: ts,
      updatedAt: ts,
    });

    let newMatchCount = 0;
    for (const found of existingFoundItems) {
      if (found.status === 'Recovered') continue;
      const computed = computeItemMatch(publicItem, found);
      if (computed) {
        const matchId = generateSafeId('match');
        batch.set(doc(db, 'matches', matchId), {
          lostItemId: computed.lostItemId,
          foundItemId: computed.foundItemId,
          matchScore: computed.matchScore,
          reasons: sanitizeStringArray(computed.reasons, 8, 200),
          status: 'Pending',
          visibility: 'campus',
          createdByUid: user.uid,
          isDemo: false,
          createdAt: ts,
          updatedAt: ts,
        });
        newMatchCount += 1;
      }
    }

    await batch.commit();
    return { itemId, newMatchCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `items/${itemId}`);
  }
}

export async function submitFoundItemReport(
  input: FoundItemFormInput,
  user: User,
  existingLostItems: CampusItem[]
): Promise<{ itemId: string; newMatchCount: number }> {
  const itemId = generateSafeId('found');
  const reporterName = clampString(
    user.displayName || user.email?.split('@')[0] || 'Campus Finder',
    FIELD_LIMITS.reporterNameMax
  );

  const features = sanitizeStringArray(
    input.features,
    FIELD_LIMITS.featureMaxCount,
    FIELD_LIMITS.featureMaxLen
  );

  const publicItem: CampusItem = {
    id: itemId,
    type: 'found',
    title: clampString(input.title, FIELD_LIMITS.titleMax),
    category: input.category,
    description: clampString(input.description, FIELD_LIMITS.descriptionMax),
    location: clampString(input.location, FIELD_LIMITS.locationMax),
    date: input.date,
    imageUrl: clampString(input.imageUrl, FIELD_LIMITS.imageUrlMax),
    color: clampString(input.color, FIELD_LIMITS.colorMax),
    brand: clampString(input.brand, FIELD_LIMITS.brandMax),
    features,
    analyzedByAi: input.analyzedByAi,
    verificationPrompts: [],
    status: 'Pending',
    visibility: 'campus',
    reporterUid: user.uid,
    reporterName,
    isDemo: false,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  try {
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    batch.set(doc(db, 'items', itemId), {
      type: publicItem.type,
      title: publicItem.title,
      category: publicItem.category,
      description: publicItem.description,
      location: publicItem.location,
      date: publicItem.date,
      imageUrl: publicItem.imageUrl,
      color: publicItem.color,
      brand: publicItem.brand,
      features: publicItem.features,
      analyzedByAi: publicItem.analyzedByAi,
      verificationPrompts: [],
      status: 'Pending',
      visibility: 'campus',
      reporterUid: user.uid,
      reporterName,
      isDemo: false,
      createdAt: ts,
      updatedAt: ts,
    });

    let newMatchCount = 0;
    for (const lost of existingLostItems) {
      if (lost.status === 'Recovered') continue;
      const computed = computeItemMatch(lost, publicItem);
      if (computed) {
        const matchId = generateSafeId('match');
        batch.set(doc(db, 'matches', matchId), {
          lostItemId: computed.lostItemId,
          foundItemId: computed.foundItemId,
          matchScore: computed.matchScore,
          reasons: sanitizeStringArray(computed.reasons, 8, 200),
          status: 'Pending',
          visibility: 'campus',
          createdByUid: user.uid,
          isDemo: false,
          createdAt: ts,
          updatedAt: ts,
        });
        newMatchCount += 1;
      }
    }

    await batch.commit();
    return { itemId, newMatchCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `items/${itemId}`);
  }
}

export async function submitVerificationClaim(
  params: {
    match: ItemMatch;
    lostItem: CampusItem;
    foundItem: CampusItem;
    answers: string[];
    additionalProof: string;
  },
  user: User
): Promise<string> {
  const claimId = generateSafeId('claim');
  const claimantName = clampString(
    user.displayName || user.email?.split('@')[0] || 'Campus Claimant',
    FIELD_LIMITS.reporterNameMax
  );
  const sanitizedAnswers = sanitizeStringArray(
    params.answers,
    FIELD_LIMITS.promptMaxCount,
    FIELD_LIMITS.claimAnswerMaxLen
  );
  if (sanitizedAnswers.length === 0) {
    throw new Error('Please answer at least one verification question.');
  }

  try {
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    batch.set(doc(db, 'claims', claimId), {
      matchId: params.match.id,
      lostItemId: params.lostItem.id,
      foundItemId: params.foundItem.id,
      claimantUid: user.uid,
      claimantName,
      answers: sanitizedAnswers,
      additionalProof: clampString(
        params.additionalProof,
        FIELD_LIMITS.additionalProofMax
      ),
      status: 'Verification',
      adminNotes: '',
      reviewedByUid: '',
      createdAt: ts,
      updatedAt: ts,
    });

    if (params.match.status === 'Pending') {
      batch.update(doc(db, 'matches', params.match.id), {
        status: 'Verification',
        updatedAt: ts,
      });
    }
    if (params.lostItem.status === 'Pending') {
      batch.update(doc(db, 'items', params.lostItem.id), {
        status: 'Verification',
        updatedAt: ts,
      });
    }
    if (params.foundItem.status === 'Pending') {
      batch.update(doc(db, 'items', params.foundItem.id), {
        status: 'Verification',
        updatedAt: ts,
      });
    }

    await batch.commit();
    return claimId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `claims/${claimId}`);
  }
}

/**
 * Strictly for verified Admin Review (enforced by Firestore rules on items/{id}/private/ownership).
 */
export async function fetchPrivateOwnershipForAdmin(
  lostItemId: string
): Promise<PrivateOwnershipRecord | null> {
  const path = `items/${lostItemId}/private/ownership`;
  try {
    const snap = await getDoc(doc(db, 'items', lostItemId, 'private', 'ownership'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ownerUid: String(data.ownerUid ?? ''),
      privateDetails: String(data.privateDetails ?? ''),
      expectedAnswers: Array.isArray(data.expectedAnswers)
        ? data.expectedAnswers.map(String)
        : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function reviewClaimAsAdmin(
  claim: VerificationClaim,
  decision: 'Approved' | 'Rejected' | 'Recovered',
  adminNotes: string,
  adminUid: string
): Promise<void> {
  const nextItemStatus = decision === 'Rejected' ? 'Pending' : decision;
  try {
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    batch.update(doc(db, 'claims', claim.id), {
      status: decision,
      adminNotes: clampString(adminNotes, FIELD_LIMITS.adminNotesMax),
      reviewedByUid: adminUid,
      updatedAt: ts,
    });

    batch.update(doc(db, 'matches', claim.matchId), {
      status: nextItemStatus,
      updatedAt: ts,
    });

    batch.update(doc(db, 'items', claim.lostItemId), {
      status: nextItemStatus,
      updatedAt: ts,
    });

    batch.update(doc(db, 'items', claim.foundItemId), {
      status: nextItemStatus,
      updatedAt: ts,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `claims/${claim.id}`);
  }
}
