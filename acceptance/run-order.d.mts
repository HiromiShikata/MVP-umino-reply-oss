export type RunOrderItem = { name: string; serial?: boolean; needsRecords?: boolean };
export type RunOrderPhase<T extends RunOrderItem> = { concurrent: boolean; items: T[] };
export declare const planPhases: <T extends RunOrderItem>(items: ReadonlyArray<T>) => Array<RunOrderPhase<T>>;
