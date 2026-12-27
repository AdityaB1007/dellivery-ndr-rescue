function validateCohort(name, cohort) {
  if (!cohort || !Number.isSafeInteger(cohort.eligible) || !Number.isSafeInteger(cohort.rto) ||
      !Number.isSafeInteger(cohort.delivered) || cohort.eligible < 0 || cohort.rto < 0 || cohort.delivered < 0 ||
      cohort.rto + cohort.delivered > cohort.eligible) {
    throw new Error(`${name} needs non-negative integer eligible, rto and delivered counts, with outcomes no greater than eligible`);
  }
  const unknown = cohort.eligible - cohort.rto - cohort.delivered;
  const known = cohort.rto + cohort.delivered;
  return {
    ...cohort, unknown,
    coverage: cohort.eligible ? known / cohort.eligible : null,
    rtoAmongKnown: known ? cohort.rto / known : null,
    rtoLowerBound: cohort.eligible ? cohort.rto / cohort.eligible : null,
    rtoUpperBound: cohort.eligible ? (cohort.rto + unknown) / cohort.eligible : null
  };
}

export function compareOutcomes(input) {
  const intervention = validateCohort('intervention', input?.intervention);
  const comparison = validateCohort('comparison', input?.comparison);
  const complete = intervention.unknown === 0 && comparison.unknown === 0 && intervention.eligible > 0 && comparison.eligible > 0;
  return {
    intervention, comparison,
    observedDifference: complete ? intervention.rtoAmongKnown - comparison.rtoAmongKnown : null,
    possibleDifference: intervention.eligible && comparison.eligible ? {
      lower: intervention.rtoLowerBound - comparison.rtoUpperBound,
      upper: intervention.rtoUpperBound - comparison.rtoLowerBound
    } : null,
    interpretation: 'Descriptive comparison only. Causal impact requires a comparable control, appropriate assignment, and follow-up.'
  };
}
