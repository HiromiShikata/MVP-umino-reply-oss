const answerEngineItems = new Set(['grounding', 'injection', 'speed-product-owned']);

export const failedAnswerCount = (log) =>
  log.split(/\r?\n/).filter((line) => line.includes('answer engine failed:')).length;

export const withAnswerEngineVerdict = (itemName, result, failedAnswers) => {
  if (!answerEngineItems.has(itemName) || failedAnswers === 0) return result;
  return {
    ...result,
    status: 'FAIL',
    detail: `${failedAnswers} answers failed in the AI engine of the product; ${result.detail}`,
  };
};
