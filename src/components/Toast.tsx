import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Button } from './Button';

type Tone = 'info' | 'success' | 'warning' | 'error';
interface Toast { id: number; tone: Tone; title: string; text?: string }
const Ctx = createContext<(t: Omit<Toast, 'id'>) => void>(() => undefined);
let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const remove = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++seq;
    setItems((xs) => [...xs.slice(-3), { ...t, id }]);
    setTimeout(() => remove(id), t.tone === 'error' ? 8000 : 5000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite" aria-relevant="additions">
        {items.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'}>
            <div><b>{t.title}</b>{t.text}</div>
            <Button variant="ghost" compact iconOnly icon="close" onClick={() => remove(t.id)}>Đóng thông báo</Button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
