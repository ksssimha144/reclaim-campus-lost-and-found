import React, { useState } from 'react';
import { AlertCircle, Loader2, Lock, X } from 'lucide-react';
import { FIELD_LIMITS } from '../shared/constants.ts';
import type { CampusItem, ItemMatch } from '../types/reclaim.ts';

interface VerificationModalProps {
  match: ItemMatch;
  lostItem: CampusItem;
  foundItem: CampusItem;
  onClose: () => void;
  onSubmit: (answers: string[], additionalProof: string) => Promise<void>;
}

export function VerificationModal({
  match,
  lostItem,
  foundItem,
  onClose,
  onSubmit,
}: VerificationModalProps) {
  const prompts =
    lostItem.verificationPrompts.length > 0
      ? lostItem.verificationPrompts
      : [
          'Describe a hidden mark, engraving, sticker, or contents only the owner would know.',
        ];

  const [answers, setAnswers] = useState<string[]>(prompts.map(() => ''));
  const [additionalProof, setAdditionalProof] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  function updateAnswer(index: number, value: string) {
    setAnswers((prev) => prev.map((a, idx) => (idx === index ? value : a)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const trimmedAnswers = answers.map((a) => a.trim());
    if (trimmedAnswers.some((a) => a.length < 2)) {
      setErrorMsg('Please provide a clear answer to every verification question.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(trimmedAnswers, additionalProof.trim());
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not submit verification claim. Please try again.'
      );
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-indigo-700 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Private Ownership Verification</span>
            </div>
            <h2
              id="verify-modal-title"
              className="text-lg font-bold text-[#0F172A]"
            >
              Verify claim for {lostItem.title}
            </h2>
            <p className="text-xs text-slate-500">
              Matched with {foundItem.title} ·{' '}
              <span className="font-mono tabular-nums font-semibold text-indigo-700">
                {match.matchScore}% match
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification dialog"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            To protect the rightful owner, private ownership answers are never disclosed here. Your responses are sent directly to campus administrators for blind verification against the owner&apos;s sealed record.
          </p>

          <div className="space-y-4">
            {prompts.map((question, idx) => (
              <div key={idx} className="space-y-1.5">
                <label
                  htmlFor={`verify-answer-${idx}`}
                  className="block text-sm font-semibold text-[#0F172A]"
                >
                  {idx + 1}. {question}
                </label>
                <input
                  id={`verify-answer-${idx}`}
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.claimAnswerMaxLen}
                  value={answers[idx] ?? ''}
                  onChange={(e) => updateAnswer(idx, e.target.value)}
                  placeholder="Enter your answer..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            ))}

            <div className="space-y-1.5">
              <label
                htmlFor="additional-proof"
                className="block text-xs font-semibold text-slate-700"
              >
                Additional Proof of Ownership (Optional)
              </label>
              <textarea
                id="additional-proof"
                rows={3}
                maxLength={FIELD_LIMITS.additionalProofMax}
                value={additionalProof}
                onChange={(e) => setAdditionalProof(e.target.value)}
                placeholder="Mention purchase details, exact spot where you left it, or any other identifying trait."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none resize-y"
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs font-medium text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Submitting Claim...' : 'Submit Verification'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
