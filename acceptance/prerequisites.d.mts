export type PrerequisiteOptions = {
  aiBaseUrl: string | undefined;
  forbiddenWords: string | undefined;
};

export declare const missingPrerequisite: (itemName: string, provided: PrerequisiteOptions) => string | null;
