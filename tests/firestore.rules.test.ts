import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Firestore Security Rules Invariants', () => {
  const rulesText = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );

  it('enforces rules_version 2 and default-deny catch-all', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('strictly isolates private ownership details and forbids listing them', () => {
    expect(rulesText).toContain('match /private/{docId}');
    expect(rulesText).toContain('allow list: if false;');
    expect(rulesText).toContain('existing().ownerUid == request.auth.uid || isAdmin()');
  });

  it('prevents email spoofing by requiring email_verified == true for writes and admin checks', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
  });

  it('enforces strict schema keys, server timestamps, and terminal Recovered lock', () => {
    expect(rulesText).toContain('data.keys().hasOnly(');
    expect(rulesText).toContain('incoming().createdAt == request.time');
    expect(rulesText).toContain('incoming().updatedAt == request.time');
    expect(rulesText).toContain("existing().status != 'Recovered' || isAdmin()");
  });

  it('never allows blanket list queries on claims or private data', () => {
    expect(rulesText).not.toMatch(/allow list:\s*if\s*isSignedIn\(\);/);
    expect(rulesText).toContain(
      'allow list: if isVerifiedUser()\n        && (isAdmin() || existing().claimantUid == request.auth.uid);'
    );
  });
});
