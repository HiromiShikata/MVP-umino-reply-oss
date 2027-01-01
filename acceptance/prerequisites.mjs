const missingPrerequisite = (itemName, provided) => {
  if ((itemName === 'grounding' || itemName === 'injection') && provided.aiBaseUrl === undefined)
    return 'no AI service: --ai-base-url was not given';
  if (itemName === 'other-companies' && provided.forbiddenWords === undefined)
    return 'no forbidden-words list: --forbidden-words was not given';
  return null;
};

export { missingPrerequisite };
