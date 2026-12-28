import type { DatasetMode, SlotReservation } from './types.ts';

export function computeMae(actuals: number[], predictions: number[]): number | null {
  if (actuals.length === 0 || actuals.length !== predictions.length) return null;
  let absSum = 0;
  for (let i = 0; i < actuals.length; i++) {
    const a = Number(actuals[i]);
    const p = Number(predictions[i]);
    if (!Number.isFinite(a) || !Number.isFinite(p)) return null;
    absSum += Math.abs(a - p);
  }
  return Number((absSum / actuals.length).toFixed(2));
}

/**
 * Weighted Absolute Percentage Error (WAPE).
 * Returns null (undefined metric) when total actual denominator <= 0 to prevent division by zero.
 */
export function computeWape(actuals: number[], predictions: number[]): number | null {
  if (actuals.length === 0 || actuals.length !== predictions.length) return null;
  let absSum = 0;
  let actualSum = 0;
  for (let i = 0; i < actuals.length; i++) {
    const a = Number(actuals[i]);
    const p = Number(predictions[i]);
    if (!Number.isFinite(a) || !Number.isFinite(p)) return null;
    absSum += Math.abs(a - p);
    actualSum += a;
  }
  if (actualSum <= 0) return null;
  return Number(((absSum / actualSum) * 100).toFixed(2));
}

/**
 * Summarizes today's fulfilled sales strictly excluding mismatched datasetMode
 * and excluding future-serviceDate reservations.
 */
export function summarizeTodayFulfilledSales(
  reservations: SlotReservation[],
  todayServiceDate: string,
  datasetMode: DatasetMode
): { fulfilledCount: number; fulfilledPortions: number; totalAmount: number } {
  const eligible = reservations.filter(
    (r) =>
      r.datasetMode === datasetMode &&
      r.serviceDate === todayServiceDate &&
      r.status === 'fulfilled'
  );

  return {
    fulfilledCount: eligible.length,
    fulfilledPortions: eligible.reduce((sum, r) => sum + r.totalPortions, 0),
    totalAmount: eligible.reduce((sum, r) => sum + r.totalAmount, 0),
  };
}

export interface ScenarioEconomicsInput {
  avoidedWastePortionsPerDay: number;
  avoidableCostPerPortion: number;
  serviceDaysPerMonth: number;
  incrementalSoldPortionsPerDay?: number;
  contributionMarginPerPortion?: number;
  addedOperationalCostPerMonth?: number;
  subscriptionFeePerMonth: number;
}

export interface ScenarioEconomicsOutput {
  label: 'SCENARIO_ONLY';
  grossAvoidableCostSavedPerMonth: number;
  incrementalMarginPerMonth: number;
  netVendorBenefitPerMonth: number;
  benefitToFeeRatio: number | null;
}

export function computeScenarioEconomics(input: ScenarioEconomicsInput): ScenarioEconomicsOutput {
  const wastePortions = Math.max(0, Number(input.avoidedWastePortionsPerDay) || 0);
  const avoidableCost = Math.max(0, Number(input.avoidableCostPerPortion) || 0);
  const days = Math.max(0, Number(input.serviceDaysPerMonth) || 0);
  const extraPortions = Math.max(0, Number(input.incrementalSoldPortionsPerDay) || 0);
  const margin = Math.max(0, Number(input.contributionMarginPerPortion) || 0);
  const addedCost = Math.max(0, Number(input.addedOperationalCostPerMonth) || 0);
  const fee = Math.max(0, Number(input.subscriptionFeePerMonth) || 0);

  const grossAvoidableCostSavedPerMonth = Math.round(wastePortions * avoidableCost * days);
  const incrementalMarginPerMonth = Math.round(extraPortions * margin * days);
  const netVendorBenefitPerMonth = Math.round(
    grossAvoidableCostSavedPerMonth + incrementalMarginPerMonth - addedCost - fee
  );

  const benefitToFeeRatio =
    fee > 0
      ? Number(
          ((grossAvoidableCostSavedPerMonth + incrementalMarginPerMonth) / fee).toFixed(2)
        )
      : null;

  return {
    label: 'SCENARIO_ONLY',
    grossAvoidableCostSavedPerMonth,
    incrementalMarginPerMonth,
    netVendorBenefitPerMonth,
    benefitToFeeRatio,
  };
}
