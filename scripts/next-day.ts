// The next day to fill (`make add`, `make propose`, `make replay`): the one
// after the last day already used, whether it has a project or was skipped
// (SKIPPED_DAYS in src/config.json).
export const nextFreeDay = (
  data: { days: number[] }[],
  skippedDays: number[],
): number =>
  Math.max(0, ...data.flatMap(({ days }) => days), ...skippedDays) + 1;
