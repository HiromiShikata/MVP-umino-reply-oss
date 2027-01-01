import { Button } from '../../../components/ui/Button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '../../../components/ui/Dialog';

export const InquiryDeleteDialog = ({ onDelete }: { readonly onDelete: () => void }) => (
  <Dialog>
    <DialogTrigger asChild>
      <Button variant="secondary" className="min-h-11 bg-surface px-4 text-base font-bold text-[#B42318] shadow-none">
        削除
      </Button>
    </DialogTrigger>
    <DialogContent className="max-w-sm">
      <DialogTitle>問い合わせの削除</DialogTitle>
      <DialogDescription>削除すると元に戻せません。</DialogDescription>
      <DialogFooter className="gap-2">
        <DialogClose asChild>
          <Button variant="secondary" className="min-h-11 text-base">
            キャンセル
          </Button>
        </DialogClose>
        <Button className="min-h-11 bg-[#B42318] text-base font-bold text-white" onClick={onDelete}>
          削除する
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
