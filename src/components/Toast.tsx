import { useState, useCallback } from 'react';

interface ToastItem {
  id: number;
  message: string;
}

let toastId = 0;
let addToastGlobal: ((msg: string) => void) | null = null;

export function toast(message: string) {
  addToastGlobal?.(message);
}

export function Toasts() {
  const [items, setItems] = useState<ToastItem[]>([]);

  addToastGlobal = useCallback((message: string) => {
    const id = ++toastId;
    setItems((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  if (!items.length) return null;

  return (
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className="toast">{t.message}</div>
      ))}
    </div>
  );
}
