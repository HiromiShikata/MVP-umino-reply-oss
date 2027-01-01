export const finalExitCode = (results, serverStoppedDuringRun) =>
  [...results.values()].some((result) => result.status === 'FAIL') || serverStoppedDuringRun ? 1 : 0;
