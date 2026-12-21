import {AlertCircle, Eye, RotateCcw, Sparkles} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {checkEydText, countEydWords, getEffectiveEydConfig} from '../lib/eydChecker';
import type {EydCheckMode, EydConfig} from '../types';

interface Props {
  value: string;
  config?: EydConfig;
  mode?: EydCheckMode;
  disabled?: boolean;
  onApplyFix?: (fixedText: string) => void;
  undoValue?: string | null;
  undoLabel?: string;
  onUndo?: () => void;
  compact?: boolean;
  forceCheck?: boolean;
  showWordCount?: boolean;
  warnCharLimit?: number;
}

export function EydHint({
  value,
  config,
  mode = 'capaian',
  disabled,
  onApplyFix,
  undoValue,
  undoLabel,
  onUndo,
  compact = false,
  forceCheck = false,
  showWordCount = true,
  warnCharLimit = 320,
}: Props) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  const [showPreview, setShowPreview] = useState(false);
  const isFirstRender = useRef(true);
  const skipNextDebounce = useRef(false);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      setDebouncedValue(value);
      return;
    }
    if (skipNextDebounce.current || forceCheck || !value.trim()) {
      skipNextDebounce.current = false;
      setDebouncedValue(value);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedValue(value);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [value, forceCheck]);

  const effectiveConfig = useMemo(() => getEffectiveEydConfig(config, mode), [config, mode]);

  const result = useMemo(
    () => checkEydText(debouncedValue, config, mode),
    [debouncedValue, config, mode]
  );

  useEffect(() => {
    if (!result.canAutoFix && showPreview) {
      setShowPreview(false);
    }
  }, [result.canAutoFix, showPreview]);

  const wordCount = useMemo(() => countEydWords(value), [value]);
  const charCount = value.length;
  const isOverWarnLimit = charCount > warnCharLimit;
  const hasUndo = undoValue !== undefined && undoValue !== null && !disabled && Boolean(onUndo);
  const showIssues =
    effectiveConfig.aktif && Boolean(debouncedValue.trim()) && result.issues.length > 0;

  if (!showIssues && !hasUndo && (!showWordCount || charCount === 0)) {
    return null;
  }

  const summary = result.issues.map((i) => i.message).join(' ');

  const handleApplyFixClick = () => {
    if (!onApplyFix) return;
    skipNextDebounce.current = true;
    setShowPreview(false);
    onApplyFix(result.fixedText);
  };

  return (
    <div className="mt-1.5 space-y-1.5">
      {showIssues && (
        <div
          className={`rounded-lg border border-amber-200/90 bg-amber-50/80 px-2.5 py-2 text-amber-950 ${
            compact ? 'text-[11px] leading-snug' : 'text-xs leading-snug'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="flex items-start gap-1.5 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">
                <strong className="font-semibold">
                  {result.issues.length === 1 ? 'Saran EYD:' : `${result.issues.length} saran EYD:`}
                </strong>{' '}
                {summary}
              </span>
            </div>

            {result.canAutoFix && !disabled && onApplyFix && (
              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                <button
                  type="button"
                  onClick={() => setShowPreview((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300/80 bg-amber-100/60 hover:bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-900 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Eye className="w-3 h-3" />
                  <span>{showPreview ? 'Tutup' : 'Pratinjau'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleApplyFixClick}
                  title={`Ubah menjadi: "${result.fixedText}"`}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white hover:bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-950 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-amber-600" />
                  <span>Rapikan</span>
                </button>
              </div>
            )}
          </div>

          {showPreview && result.canAutoFix && (
            <div className="mt-2 pt-1.5 border-t border-amber-200/80 text-[11px] text-slate-800">
              <span className="font-semibold text-amber-900">Hasil perbaikan: </span>
              <span className="break-words">&ldquo;{result.fixedText}&rdquo;</span>
            </div>
          )}
        </div>
      )}

      {(hasUndo || (showWordCount && charCount > 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div>
            {hasUndo && (
              <button
                type="button"
                onClick={() => {
                  skipNextDebounce.current = true;
                  onUndo?.();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3 text-slate-500" />
                <span>{undoLabel || 'Urungkan perubahan'}</span>
              </button>
            )}
          </div>

          {showWordCount && charCount > 0 && (
            <div
              className={`tabular-nums ml-auto ${
                isOverWarnLimit ? 'text-amber-700 font-medium' : 'text-slate-400'
              }`}
            >
              {effectiveConfig.aktif && effectiveConfig.min_kata_aktif && wordCount < effectiveConfig.min_kata
                ? `${wordCount}/${effectiveConfig.min_kata} kata`
                : `${wordCount} kata`}
              <span className="mx-1" aria-hidden="true">·</span>
              <span>{charCount} kar</span>
              {isOverWarnLimit && (
                <span className="ml-1">(panjang, cek pratinjau cetak)</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
