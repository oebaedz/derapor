import {AlertCircle, Sparkles} from 'lucide-react';
import {useMemo} from 'react';
import {checkEydText} from '../lib/eydChecker';
import type {EydConfig} from '../types';

interface Props {
  value: string;
  config?: EydConfig;
  disabled?: boolean;
  onApplyFix?: (fixedText: string) => void;
  compact?: boolean;
}

export function EydHint({value, config, disabled, onApplyFix, compact = false}: Props) {
  const result = useMemo(() => checkEydText(value, config), [value, config]);

  if (config?.aktif === false || !value.trim() || result.issues.length === 0) {
    return null;
  }

  const summary = result.issues.map((i) => i.message).join(' ');

  return (
    <div
      className={`mt-1.5 flex items-start justify-between gap-2 rounded-lg border border-amber-200/90 bg-amber-50/70 px-2.5 py-1.5 text-amber-900 ${
        compact ? 'text-[10px] leading-snug' : 'text-[11px] leading-snug'
      }`}
    >
      <div className="flex items-start gap-1.5 min-w-0">
        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
        <span className="min-w-0 break-words">
          <strong className="font-semibold">
            {result.issues.length === 1 ? 'Saran EYD:' : `${result.issues.length} saran EYD:`}
          </strong>{' '}
          {summary}
        </span>
      </div>
      {result.canAutoFix && !disabled && onApplyFix && (
        <button
          type="button"
          onClick={() => onApplyFix(result.fixedText)}
          title={`Ubah menjadi: "${result.fixedText}"`}
          className="shrink-0 inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white hover:bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 whitespace-nowrap cursor-pointer transition-colors"
        >
          <Sparkles className="w-3 h-3 text-amber-600" />
          <span>Rapikan</span>
        </button>
      )}
    </div>
  );
}
