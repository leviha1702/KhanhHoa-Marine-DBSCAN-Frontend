import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { Button } from '../../components/Button';
import { SelectField, TextareaField, TextField } from '../../components/Field';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { publicApi } from '../../services/api';
import type { ApiError, Feedback } from '../../services/types';

const MAX_IMAGES = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** F1.8 Gửi phản hồi / báo lỗi: loại, mô tả, tối đa 3 ảnh (≤ 5 MB), email liên hệ; tự ghi trang đang xem, trình duyệt, tài khoản. */
export function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const loc = useLocation();
  const toast = useToast();
  const { me: user } = useAuth();
  const [type, setType] = useState<Feedback['type']>('bug');
  const [content, setContent] = useState('');
  const [email, setEmail] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [fileErr, setFileErr] = useState('');
  const page = loc.pathname + loc.search;
  const m = useMutation({
    mutationFn: () => publicApi.sendFeedback({ type, content, page, email: user ? undefined : email.trim() || undefined, images }),
    onSuccess: () => { toast({ tone: 'success', title: 'Đã gửi phản hồi', text: 'Cảm ơn bạn. Quản trị viên sẽ xem và xử lý.' }); setContent(''); setImages([]); setEmail(''); onClose(); },
  });
  const err = m.error as ApiError | null;
  const fieldErr = (k: string) => err?.errors?.[k]?.[0];
  const imageErr = fileErr || Object.entries(err?.errors ?? {}).find(([k]) => k.startsWith('images'))?.[1][0];
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  const pick = (list: FileList | null) => {
    setFileErr('');
    const files = Array.from(list ?? []);
    const bad = files.find((f) => !IMAGE_TYPES.includes(f.type));
    if (bad) { setFileErr(`${bad.name}: chỉ nhận ảnh PNG, JPG hoặc WebP.`); return; }
    const big = files.find((f) => f.size > MAX_BYTES);
    if (big) { setFileErr(`${big.name}: ảnh tối đa 5 MB.`); return; }
    const next = [...images, ...files];
    if (next.length > MAX_IMAGES) setFileErr(`Tối đa ${MAX_IMAGES} ảnh; đã giữ ${MAX_IMAGES} ảnh đầu.`);
    setImages(next.slice(0, MAX_IMAGES));
  };
  return (
    <Modal open={open} title="Gửi phản hồi" onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button type="submit" form="feedback-form" loading={m.isPending}>Gửi phản hồi</Button></>}>
      <form id="feedback-form" className="stack" onSubmit={submit} noValidate>
        <p className="text-muted text-small">Trang đang xem: <span className="mono">{page}</span>{user ? <> · gửi với tài khoản <b>{user.email}</b></> : null}</p>
        <SelectField label="Loại" value={type} onChange={(e) => setType(e.target.value as Feedback['type'])}>
          <option value="bug">Báo lỗi</option><option value="idea">Góp ý</option><option value="question">Câu hỏi</option>
        </SelectField>
        <TextareaField label="Nội dung" required value={content} onChange={(e) => setContent(e.target.value)} placeholder="Mô tả lỗi hoặc góp ý của bạn" error={fieldErr('content')} maxLength={5000} data-autofocus />
        {!user && <TextField label="Email liên hệ (tùy chọn)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldErr('email')} placeholder="ten@example.com" autoComplete="email" />}
        <div className="field">
          <label className="field-label" htmlFor="fb-file">Ảnh chụp màn hình (tùy chọn)</label>
          <input id="fb-file" type="file" multiple accept="image/png,image/jpeg,image/webp" className="input" style={{ paddingTop: 4 }} disabled={images.length >= MAX_IMAGES}
            onChange={(e) => { pick(e.target.files); e.target.value = ''; }} aria-describedby="fb-file-hint" />
          <span id="fb-file-hint" className="field-hint">PNG, JPG, WebP; tối đa {MAX_IMAGES} ảnh, mỗi ảnh 5 MB.</span>
          {images.length > 0 && (
            <ul className="stack" style={{ gap: 4, margin: '6px 0 0', padding: 0, listStyle: 'none' }} aria-label="Ảnh đã chọn">
              {images.map((f, i) => (
                <li key={`${f.name}-${i}`} className="row text-small" style={{ justifyContent: 'space-between' }}>
                  <span className="mono" style={{ overflowWrap: 'anywhere' }}>{f.name} · {Math.max(1, Math.round(f.size / 1024))} KB</span>
                  <Button variant="ghost" compact onClick={() => setImages((xs) => xs.filter((_, j) => j !== i))}>{`Bỏ ảnh ${f.name}`}</Button>
                </li>
              ))}
            </ul>
          )}
          {imageErr && <span className="field-error" role="alert">{imageErr}</span>}
        </div>
        {err && !err.errors && <p className="field-error" role="alert">{err.status === 429 ? 'Bạn đã gửi quá 5 phản hồi trong một giờ. Vui lòng thử lại sau.' : err.message}</p>}
      </form>
    </Modal>
  );
}
