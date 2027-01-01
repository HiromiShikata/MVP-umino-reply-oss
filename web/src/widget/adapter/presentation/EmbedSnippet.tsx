export const EmbedSnippet = ({ snippet }: { readonly snippet: string }) => (
  <textarea
    readOnly
    aria-label="埋め込みコード"
    rows={3}
    value={snippet}
    onFocus={(event) => event.target.select()}
    className="w-full rounded-lg border border-line bg-surface p-3 font-mono text-sm text-text"
  />
);
