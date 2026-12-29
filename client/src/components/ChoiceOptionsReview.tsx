import React from 'react';
import { CheckCircle, XCircle } from '@phosphor-icons/react';
import { MathText } from './MathText';
import type { QuestionOption } from '../types';

interface ChoiceOptionsReviewProps {
  options: QuestionOption[];
  correctAnswer?: string;
  userAnswer?: string;
}

function toKeySet(val?: string): Set<string> {
  return new Set(
    String(val || '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .split('')
      .filter(Boolean)
  );
}

export const ChoiceOptionsReview: React.FC<ChoiceOptionsReviewProps> = ({
  options,
  correctAnswer,
  userAnswer,
}) => {
  if (!options || options.length === 0) return null;

  const correctSet = toKeySet(correctAnswer);
  const userSet = toKeySet(userAnswer);

  return (
    <div className="space-y-2">
      {options.map((opt) => {
        const key = opt.key.toUpperCase();
        const isCorrect = correctSet.has(key);
        const isSelected = userSet.has(key);

        let containerClass = 'border-[var(--border)] bg-[var(--surface-subtle)]';
        let badgeClass =
          'bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--fg-muted)]';

        if (isCorrect) {
          containerClass = 'border-[var(--accent-run)]/50 bg-[var(--accent-run-soft)]';
          badgeClass = 'bg-[var(--accent-run)] text-white';
        } else if (isSelected) {
          containerClass = 'border-[var(--danger)]/50 bg-[var(--danger-soft)]';
          badgeClass = 'bg-[var(--danger)] text-white';
        }

        return (
          <div
            key={opt.key}
            className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${containerClass}`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 ${badgeClass}`}
              >
                {key}
              </span>
              <MathText content={opt.text} className="flex-1 min-w-0 text-sm" />
            </div>

            <div className="shrink-0 flex items-center gap-1.5 text-xs font-semibold pt-0.5">
              {isCorrect && isSelected && (
                <span className="inline-flex items-center gap-1 text-[var(--accent-run)]">
                  <CheckCircle size={15} weight="fill" aria-hidden="true" />
                  你的选择 · 正确
                </span>
              )}
              {isCorrect && !isSelected && (
                <span className="inline-flex items-center gap-1 text-[var(--accent-run)]">
                  <CheckCircle size={15} weight="fill" aria-hidden="true" />
                  正确答案
                </span>
              )}
              {!isCorrect && isSelected && (
                <span className="inline-flex items-center gap-1 text-[var(--danger)]">
                  <XCircle size={15} weight="fill" aria-hidden="true" />
                  你的选择 · 误选
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
