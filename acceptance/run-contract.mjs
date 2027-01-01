const releasedAiLimitation =
  "the AI's answer time is reported by item speed-ai-answer; not judged: the 2 s end to end needs the released product's AI";

// The AI stand-in answers instantly, so the 2 s end-to-end criterion is never
// measured here: a within-budget p90 is NOT RUN, never PASS. Only an over-budget
// product-owned p90 is a FAIL.
export const speedResult = (p90) => ({
  status: p90 <= 2000 ? 'NOT RUN' : 'FAIL',
  detail: `product's own time: web first characters p90=${Math.round(p90)} ms of 2000 ms; ${releasedAiLimitation}; the phone reply delay is measured by item phone`,
});

export const answerFailureCount = ({ logFailures, storedFailuresBefore, storedFailuresAfter }) =>
  Math.max(logFailures, storedFailuresAfter - storedFailuresBefore);

export const standInDetail = (itemName, detail) => {
  if (itemName === 'grounding' || itemName === 'injection') return `${detail}; answered by the AI stand-in`;
  if (itemName === 'phone') return `${detail}; answered by the AI stand-in; not judged: the AI's answer time`;
  return detail;
};

export const playwrightArguments = ({ files, project, shard }) => [
  'test',
  ...files,
  ...(project === undefined ? [] : [`--project=${project}`]),
  ...(shard === undefined ? [] : [`--shard=${shard}`]),
];
