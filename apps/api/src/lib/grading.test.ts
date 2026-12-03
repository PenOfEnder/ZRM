import { describe, expect, it } from 'vitest';
import { average, computeSemaphore, evaluateProgress, validateRubricWeights } from './grading.js';

const items = [
  { key: 'tasks', label: 'Tareas', weight: 50 },
  { key: 'exam', label: 'Examen', weight: 20 },
  { key: 'project', label: 'Proyecto', weight: 30 }
];

describe('promedio ponderado y semáforo Kárdex (ERS)', () => {
  it('aplica las ponderaciones y redondea a dos decimales', () => {
    expect(average(items, { tasks: 8.5, exam: 9, project: 7 })).toBe(8.15);
  });

  it('conserva el cero como calificación válida', () => {
    expect(average(items, { tasks: 0, exam: 10, project: 10 })).toBe(5);
  });

  it('no calcula un promedio final completo cuando faltan rubros', () => {
    expect(average(items, { tasks: 10, exam: null, project: 10 })).toBeNull();
    expect(average(items, { tasks: 10, project: 10 })).toBeNull();
  });

  it('calcula porcentaje evaluado, puntos acumulados y promedio parcial en tiempo real', () => {
    const progress = evaluateProgress(items, { tasks: 9, exam: 8, project: null });
    expect(progress.evaluatedPercentage).toBe(70);
    expect(progress.accumulatedPoints).toBe(6.1); // 9*0.5 + 8*0.2 = 4.5 + 1.6 = 6.1
    expect(progress.partialAverage).toBe(8.71); // (450 + 160) / 70 = 8.7142...
    expect(progress.finalAverage).toBeNull();
    expect(progress.effectiveAverage).toBe(8.71);
    expect(progress.semaphore).toBe('green');
    expect(progress.semaphoreCode).toBe('OK');
  });

  it('asigna semáforo verde (>=8.0), ámbar (6.0-7.99) y rojo (<6.0) por defecto y permite umbrales configurables por curso', () => {
    expect(computeSemaphore(8.0).color).toBe('green');
    expect(computeSemaphore(7.99).color).toBe('amber');
    expect(computeSemaphore(6.0).color).toBe('amber');
    expect(computeSemaphore(5.99).color).toBe('red');
    expect(computeSemaphore(null).color).toBe('pending');

    // Umbral personalizado por curso (ej. greenThreshold = 7.0, passScore = 6.0)
    expect(computeSemaphore(7.2, { passScore: 6.0, greenThreshold: 7.0 }).color).toBe('green');
    expect(computeSemaphore(6.5, { passScore: 6.0, greenThreshold: 7.0 }).color).toBe('amber');
  });

  it('valida que la suma de rubros de evaluación no exceda 100 %', () => {
    expect(validateRubricWeights([{ weight: 30 }, { weight: 30 }, { weight: 20 }])).toEqual({
      valid: true,
      totalWeight: 80,
      availableWeight: 20
    });
    expect(validateRubricWeights([{ weight: 50 }, { weight: 30 }, { weight: 30 }]).valid).toBe(false);
  });
});
