import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import {
  CAMPUS_LOCATIONS,
  FIELD_LIMITS,
  ITEM_CATEGORIES,
  type ItemCategory,
} from '../shared/constants.ts';
import type {
  AiVisionAnalysis,
  FoundItemFormInput,
  LostItemFormInput,
} from '../types/reclaim.ts';
import { ImageUploadField } from './ImageUploadField.tsx';

interface ReportItemFormProps {
  mode: 'lost' | 'found';
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onSubmitLost?: (input: LostItemFormInput) => Promise<{ newMatchCount: number }>;
  onSubmitFound?: (input: FoundItemFormInput) => Promise<{ newMatchCount: number }>;
  onViewMatches: () => void;
}

export function ReportItemForm({
  mode,
  isSignedIn,
  onRequestSignIn,
  onSubmitLost,
  onSubmitFound,
  onViewMatches,
}: ReportItemFormProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Water Bottle');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [date, setDate] = useState(todayIso);
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [analyzedByAi, setAnalyzedByAi] = useState(false);

  // Lost-item private ownership fields (isolated in items/{id}/private/ownership)
  const [privateDetails, setPrivateDetails] = useState('');
  const [promptOne, setPromptOne] = useState(
    'Describe any hidden mark, engraving, or sticker on the item.'
  );
  const [answerOne, setAnswerOne] = useState('');
  const [promptTwo, setPromptTwo] = useState('');
  const [answerTwo, setAnswerTwo] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successInfo, setSuccessInfo] = useState<{
    message: string;
    newMatchCount: number;
  } | null>(null);

  function handleAiAnalysis(analysis: AiVisionAnalysis) {
    if (!title.trim() && analysis.suggestedTitle) {
      setTitle(analysis.suggestedTitle);
    }
    setCategory(analysis.category);
    if (analysis.color) setColor(analysis.color);
    if (analysis.brand) setBrand(analysis.brand);
    if (analysis.features.length > 0) {
      setFeaturesText(analysis.features.join(', '));
    }
    if (!description.trim() && analysis.description) {
      setDescription(analysis.description);
    }
    if (mode === 'lost' && analysis.suggestedVerificationPrompts.length > 0) {
      setPromptOne(analysis.suggestedVerificationPrompts[0]);
      if (analysis.suggestedVerificationPrompts[1]) {
        setPromptTwo(analysis.suggestedVerificationPrompts[1]);
      }
    }
    setAnalyzedByAi(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessInfo(null);

    if (!isSignedIn) {
      setErrorMsg('Please sign in with Google to submit a persistent campus report.');
      return;
    }

    if (title.trim().length < FIELD_LIMITS.titleMin) {
      setErrorMsg('Please enter an item name (at least 2 characters).');
      return;
    }
    if (description.trim().length < FIELD_LIMITS.descriptionMin) {
      setErrorMsg('Please provide a short visual description.');
      return;
    }
    if (location.trim().length < FIELD_LIMITS.locationMin) {
      setErrorMsg('Please specify the campus location.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setErrorMsg('Please select a valid date.');
      return;
    }

    const features = featuresText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, FIELD_LIMITS.featureMaxCount);

    if (mode === 'lost') {
      if (privateDetails.trim().length < FIELD_LIMITS.privateDetailsMin) {
        setErrorMsg(
          'Please enter private ownership details so campus admins can verify the rightful owner.'
        );
        return;
      }
      if (!promptOne.trim()) {
        setErrorMsg('Please provide at least one ownership verification question.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'lost' && onSubmitLost) {
        const verificationPrompts = [promptOne, promptTwo]
          .map((q) => q.trim())
          .filter(Boolean);
        const expectedAnswers = [answerOne, answerTwo]
          .map((a) => a.trim())
          .filter(Boolean);

        const res = await onSubmitLost({
          title: title.trim(),
          category,
          description: description.trim(),
          location: location.trim(),
          date,
          imageUrl,
          color: color.trim(),
          brand: brand.trim(),
          features,
          analyzedByAi,
          verificationPrompts,
          privateDetails: privateDetails.trim(),
          expectedAnswers,
        });

        setSuccessInfo({
          message:
            'Lost item report saved to Firestore with private ownership details securely isolated.',
          newMatchCount: res.newMatchCount,
        });
      } else if (mode === 'found' && onSubmitFound) {
        const res = await onSubmitFound({
          title: title.trim(),
          category,
          description: description.trim(),
          location: location.trim(),
          date,
          imageUrl,
          color: color.trim(),
          brand: brand.trim(),
          features,
          analyzedByAi,
        });

        setSuccessInfo({
          message: 'Found item logged and scanned against all active lost reports.',
          newMatchCount: res.newMatchCount,
        });
      }

      // Reset form after successful submission
      setTitle('');
      setDescription('');
      setLocation('');
      setColor('');
      setBrand('');
      setFeaturesText('');
      setImageUrl('');
      setAnalyzedByAi(false);
      setPrivateDetails('');
      setAnswerOne('');
      setAnswerTwo('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit report. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          {mode === 'lost' ? 'Report a Lost Item' : 'Report a Found Item'}
        </h1>
        <p className="text-sm text-slate-600">
          {mode === 'lost'
            ? 'Upload a photo for automatic Gemini feature extraction and store private proof-of-ownership details safely out of claimant view.'
            : 'Log an item turned in on campus. RECLAIM will immediately compute potential matches against active lost reports.'}
        </p>
      </div>

      {!isSignedIn && (
        <div className="bg-white border border-indigo-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">
                Sign in required to save reports
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Authenticate with Google so your report and private ownership details are linked to your verified campus account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestSignIn}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {successInfo && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-emerald-950">
                {successInfo.message}
              </p>
              <p className="text-xs text-emerald-800">
                {successInfo.newMatchCount > 0
                  ? `${successInfo.newMatchCount} new potential match${
                      successInfo.newMatchCount > 1 ? 'es' : ''
                    } automatically detected!`
                  : 'No immediate matches yet — your item will automatically match as new reports arrive.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onViewMatches}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            View Matches
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200"
      >
        {/* Photo & Gemini Vision */}
        <div className="p-5 sm:p-6">
          <ImageUploadField
            imageUrl={imageUrl}
            onImageUploaded={setImageUrl}
            onAiAnalysis={handleAiAnalysis}
          />
        </div>

        {/* Public Item Details */}
        <div className="p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Item Details</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Public visual attributes visible on the campus registry and used for automated matching.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="item-title"
                className="block text-xs font-semibold text-slate-700"
              >
                Item Name *
              </label>
              <input
                id="item-title"
                type="text"
                required
                maxLength={FIELD_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  mode === 'lost'
                    ? 'e.g., Matte Black Hydro Flask 32oz Water Bottle'
                    : 'e.g., Black Insulated Stainless Water Bottle'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="item-category"
                className="block text-xs font-semibold text-slate-700"
              >
                Category *
              </label>
              <select
                id="item-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] focus:border-indigo-600 focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="item-date"
                className="block text-xs font-semibold text-slate-700"
              >
                {mode === 'lost' ? 'Date Lost *' : 'Date Found *'}
              </label>
              <input
                id="item-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-[#0F172A] focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="item-location"
                className="block text-xs font-semibold text-slate-700"
              >
                {mode === 'lost'
                  ? 'Last Known Campus Location *'
                  : 'Found / Turn-in Location *'}
              </label>
              <input
                id="item-location"
                type="text"
                required
                list="campus-locations-datalist"
                maxLength={FIELD_LIMITS.locationMax}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Science Library, 2nd Floor"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
              <datalist id="campus-locations-datalist">
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="item-color"
                className="block text-xs font-semibold text-slate-700"
              >
                Primary Color
              </label>
              <input
                id="item-color"
                type="text"
                maxLength={FIELD_LIMITS.colorMax}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g., Matte Black, Navy Blue"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="item-brand"
                className="block text-xs font-semibold text-slate-700"
              >
                Brand / Make
              </label>
              <input
                id="item-brand"
                type="text"
                maxLength={FIELD_LIMITS.brandMax}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g., Hydro Flask, Yale, Apple"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="item-features"
                className="block text-xs font-semibold text-slate-700"
              >
                Distinguishing Visual Features (comma-separated)
              </label>
              <input
                id="item-features"
                type="text"
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                placeholder="e.g., wide mouth, loop cap, silver scuff near base"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="item-description"
                className="block text-xs font-semibold text-slate-700"
              >
                Public Description *
              </label>
              <textarea
                id="item-description"
                rows={3}
                required
                maxLength={FIELD_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the item's general appearance and where it was left or discovered. Do not put private verification secrets here."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none resize-y"
              />
            </div>
          </div>
        </div>

        {/* Private Ownership Section (Lost Items Only) */}
        {mode === 'lost' && (
          <div className="p-5 sm:p-6 space-y-5 bg-slate-50/50">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-1" />
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Private Ownership Verification
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Stored in an access-controlled Firestore subcollection readable strictly by you and verified campus admins. Claimants will only see your questions — never your private details or answers.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="private-details"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Private Ownership Details (Admin &amp; Owner Only) *
                </label>
                <textarea
                  id="private-details"
                  rows={3}
                  required
                  maxLength={FIELD_LIMITS.privateDetailsMax}
                  value={privateDetails}
                  onChange={(e) => setPrivateDetails(e.target.value)}
                  placeholder="e.g., Initials 'K.S.' written underneath in silver marker; dent near bottom rim; specific key tag number."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="prompt-1"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Verification Question 1 (Shown to Claimant) *
                  </label>
                  <input
                    id="prompt-1"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.promptMaxLen}
                    value={promptOne}
                    onChange={(e) => setPromptOne(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="answer-1"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Private Expected Answer 1 (Hidden)
                  </label>
                  <input
                    id="answer-1"
                    type="text"
                    maxLength={FIELD_LIMITS.expectedAnswerMaxLen}
                    value={answerOne}
                    onChange={(e) => setAnswerOne(e.target.value)}
                    placeholder="Expected answer for admin comparison"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="prompt-2"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Verification Question 2 (Optional)
                  </label>
                  <input
                    id="prompt-2"
                    type="text"
                    maxLength={FIELD_LIMITS.promptMaxLen}
                    value={promptTwo}
                    onChange={(e) => setPromptTwo(e.target.value)}
                    placeholder="e.g., What is inside the front pocket?"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="answer-2"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Private Expected Answer 2 (Hidden)
                  </label>
                  <input
                    id="answer-2"
                    type="text"
                    maxLength={FIELD_LIMITS.expectedAnswerMaxLen}
                    value={answerTwo}
                    onChange={(e) => setAnswerTwo(e.target.value)}
                    placeholder="Expected answer for admin comparison"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#0F172A] placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {errorMsg ? (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs font-medium text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Submitting runs live matching against existing campus reports.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !isSignedIn}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting
              ? 'Saving & Matching...'
              : mode === 'lost'
              ? 'Submit Lost Report'
              : 'Submit Found Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
