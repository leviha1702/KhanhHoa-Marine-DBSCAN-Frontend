import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { Button } from '../../components/Button';
import { SelectField, TextareaField } from '../../components/Field';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { publicApi } from '../../services/api';
import type { ApiError, Feedback } from '../../services/types';

/** F1.8 Gửi phản hồi / báo lỗi kèm ảnh chụp và trang đang xem. */
export function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const loc = useLocation();
  const toast = useToast();
  const [type, setType] = useState<Feedback['type']>('bug');
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState('');
  const m = useMutation({
    mutationFn: () => publicApi.sendFeedback({ type, content, page: loc.pathname, image_name: file?.name }),
    onSuccess: () => { toast({ tone: 'success', title: 'Đã gửi phản hồi', text: 'Cảm ơn bạn. Quản trị viên sẽ xem và xử lý.' }); setContent(''); setFile(null); onClose(); },
  });
  const err = m.error as ApiError | null;
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  const pick = (f: File | null) => {
    setFileErr('');
    if (f && !['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) { setFileErr('Chỉ nhận ảnh PNG, JPG hoặc WebP.'); return; }
    if (f && f.size > 5 * 1024 * 1024) { setFileErr('Ảnh tối đa 5 MB.'); return; }
    setFile(f);
  };
  return (
    <Modal open={open} title="Gửi phản hồi" onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button type="submit" form="feedback-form" loading={m.isPending}>Gửi phản hồi</Button></>}>
      <form id="feedback-form" className="stack" onSubmit={submit} noValidate>
        <p className="text-muted text-small">Trang đang xem: <span className="mono">{loc.pathname}</span></p>
        <SelectField label="Loại" value={type} onChange={(e) => setType(e.target.value as Feedback['type'])}>
          <option value="bug">Báo lỗi</option><option value="idea">Góp ý</option><option value="data">Dữ liệu</option>
        </SelectField>
        <TextareaField label="Nội dung" required value={content} onChange={(e) => setContent(e.target.value)} placeholder="Mô tả lỗi hoặc góp ý của bạn" error={err?.errors?.content} data-autofocus />
        <div className="field">
          <label className="field-label" htmlFor="fb-file">Ảnh chụp màn hình (tùy chọn)</label>
          <input id="fb-file" type="file" accept="image/png,image/jpeg,image/webp" className="input" style={{ paddingTop: 4 }} onChange={(e) => pick(e.target.files?.[0] ?? null)} aria-describedby="fb-file-hint" />
          <span id="fb-file-hint" className="field-hint">PNG, JPG, WebP, tối đa 5 MB.</span>
          {fileErr && <span className="field-error" role="alert">{fileErr}</span>}
        </div>
        {err && !err.errors && <p className="field-error" role="alert">{err.message}</p>}
      </form>
    </Modal>
  );
}
