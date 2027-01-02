export type ReplyDelayLogEntry = {
  readonly at: string;
  readonly connection?: number;
  readonly direction?: string;
  readonly type?: string;
};

export declare const replyDelaysByConnection: (entries: readonly ReplyDelayLogEntry[]) => number[];
export declare const mapAtMost: <Item, Result>(
  items: readonly Item[],
  limit: number,
  operation: (item: Item, index: number) => Promise<Result>,
) => Promise<Result[]>;
