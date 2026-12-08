import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface PitchStep {
  title: string;
  say: string;
  metric?: string;
}

interface Props {
  steps: PitchStep[];
  index: number;
  onIndex: (i: number) => void;
  onExit: () => void;
}

/** Guided demo: each step moves the app to the right screen and shows a one-line talking point. */
export const PitchMode: React.FC<Props> = ({ steps, index, onIndex, onExit }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') onIndex(Math.min(steps.length - 1, index + 1));
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') onIndex(Math.max(0, index - 1));
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, steps.length, onIndex, onExit]);

  const step = steps[index];
  return (
    <div className="pitch-bar" role="region" aria-label="Pitch mode">
      <div className="pitch-progress">
        {steps.map((s, i) => (
          <button key={s.title} className={i === index ? 'on' : i < index ? 'done' : ''} onClick={() => onIndex(i)} aria-label={`Step ${i + 1}: ${s.title}`} />
        ))}
      </div>
      <div className="pitch-body">
        <div className="pitch-step">{index + 1}/{steps.length}</div>
        <div className="pitch-text">
          <div className="pitch-title">{step.title}</div>
          <div className="pitch-say">{step.say}</div>
        </div>
        {step.metric && <div className="pitch-metric">{step.metric}</div>}
        <div className="pitch-nav">
          <button onClick={() => onIndex(Math.max(0, index - 1))} disabled={index === 0} aria-label="Previous"><ChevronLeft size={18} /></button>
          <button onClick={() => onIndex(Math.min(steps.length - 1, index + 1))} disabled={index === steps.length - 1} aria-label="Next"><ChevronRight size={18} /></button>
          <button onClick={onExit} aria-label="Exit pitch mode"><X size={16} /></button>
        </div>
      </div>
    </div>
  );
};
