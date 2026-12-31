type Props = {
  readonly page: number;
  readonly hasNextPage: boolean;
  readonly onChange: (page: number) => void;
};

export const InquiryListPagination = ({ page, hasNextPage, onChange }: Props) => (
  <div className="flex items-center justify-center gap-4">
    <button className="flex items-center gap-1" type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>
      前へ
    </button>
    <span>{page}</span>
    <button
      className="flex items-center gap-1"
      type="button"
      disabled={!hasNextPage}
      onClick={() => onChange(page + 1)}
    >
      次へ
    </button>
  </div>
);
