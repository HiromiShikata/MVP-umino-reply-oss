import { Button } from './Button';

export const ConfirmDialog = ({
  title,
  onCancel,
  onConfirm,
}: {
  readonly title: string;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) => (
  <div
    className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4"
    role="dialog"
    aria-modal="true"
    aria-label={title}
  >
    <div className="w-full max-w-md rounded-xl bg-surface p-6 shadow-lg">
      <h2 className="mb-6 text-lg font-bold">{title}</h2>
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          キャンセル
        </Button>
        <Button onClick={onConfirm}>実行</Button>
      </div>
    </div>
  </div>
);
