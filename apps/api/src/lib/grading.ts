import type { GradingItem } from '../db/schema.js';

export type SemaphoreColor = 'green' | 'amber' | 'red' | 'pending';
export type SemaphoreCode = 'OK' | 'AL' | 'RP' | 'PD';

export type GradeEvaluation = {
  evaluatedPercentage: number;
  accumulatedPoints: number;
  partialAverage: number | null;
  finalAverage: number | null;
  effectiveAverage: number | null;
  passed: boolean | null;
  semaphore: SemaphoreColor;
  semaphoreCode: SemaphoreCode;
  semaphoreLabel: string;
  passScore: number;
  greenThreshold: number;
};

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function average(items: GradingItem[], scores: Record<string, number | null | undefined>): number | null {
  if (!items.length || items.some(item => scores[item.key] == null)) return null;
  return round2(items.reduce((sum, item) => sum + Number(scores[item.key]) * Number(item.weight) / 100, 0));
}

export function computeSemaphore(
  score: number | null | undefined,
  options: { passScore?: number; greenThreshold?: number } = {}
): { color: SemaphoreColor; code: SemaphoreCode; label: string } {
  const passScore = Number(options.passScore ?? 6.0);
  const greenThreshold = Number(options.greenThreshold ?? 8.0);
  if (score == null || !Number.isFinite(score)) {
    return { color: 'pending', code: 'PD', label: 'Pendiente' };
  }
  if (score >= greenThreshold) {
    return { color: 'green', code: 'OK', label: 'Acreditado' };
  }
  if (score >= passScore) {
    return { color: 'amber', code: 'AL', label: 'En riesgo' };
  }
  return { color: 'red', code: 'RP', label: 'No acreditado' };
}

export function evaluateProgress(
  items: GradingItem[],
  scores: Record<string, number | null | undefined>,
  options: { passScore?: number; greenThreshold?: number } = {}
): GradeEvaluation {
  const passScore = Number(options.passScore ?? 6.0);
  const greenThreshold = Number(options.greenThreshold ?? 8.0);

  let evaluatedWeight = 0;
  let weightedPointsSum = 0;

  for (const item of items) {
    const val = scores[item.key];
    if (val != null && Number.isFinite(Number(val))) {
      const w = Number(item.weight);
      const s = Number(val);
      evaluatedWeight += w;
      weightedPointsSum += s * w;
    }
  }

  const evaluatedPercentage = round2(evaluatedWeight);
  const accumulatedPoints = round2(weightedPointsSum / 100);
  const partialAverage = evaluatedWeight > 0 ? round2(weightedPointsSum / evaluatedWeight) : null;
  const finalAverage = average(items, scores);
  const effectiveAverage = finalAverage ?? partialAverage;
  const sem = computeSemaphore(effectiveAverage, { passScore, greenThreshold });

  return {
    evaluatedPercentage,
    accumulatedPoints,
    partialAverage,
    finalAverage,
    effectiveAverage,
    passed: effectiveAverage == null ? null : effectiveAverage >= passScore,
    semaphore: sem.color,
    semaphoreCode: sem.code,
    semaphoreLabel: sem.label,
    passScore,
    greenThreshold
  };
}

export function validateRubricWeights(items: Array<{ weight: number }>): {
  valid: boolean;
  totalWeight: number;
  availableWeight: number;
} {
  const totalWeight = round2(items.reduce((sum, item) => sum + Number(item.weight || 0), 0));
  const availableWeight = round2(Math.max(0, 100 - totalWeight));
  const valid = items.every(item => Number(item.weight) > 0 && Number(item.weight) <= 100) && totalWeight <= 100;
  return { valid, totalWeight, availableWeight };
}
