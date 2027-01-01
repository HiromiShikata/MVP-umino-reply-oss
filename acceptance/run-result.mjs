export const finalExitCode = (results, serverStoppedDuringRun) =>
  [...results.values()].some((result) => result.status === 'FAIL') || serverStoppedDuringRun ? 1 : 0;

export const isNotRunTest = (test) => test.annotations.some((note) => note.type === 'not-run');

export const failedTests = (tests) =>
  tests.filter(
    (test) => ['unexpected', 'flaky', 'timedOut', 'interrupted'].includes(test.status) && !isNotRunTest(test),
  );
