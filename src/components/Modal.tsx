import { useEffect, useRef } from 'react';
import { useAppStore } from '../stores/app';

export function Modal() {
  const { modal, closeModal } = useAppStore();
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (modal.open) {
      document.body.classList.add('modal-open');
      bodyRef.current?.focus({ preventScroll: true });
    } else {
      document.body.classList.remove('modal-open');
    }
    return () => document.body.classList.remove('modal-open');
  }, [modal.open]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [closeModal]);

  if (!modal.open) return null;

  return (
    <div
      className="modal open"
      aria-hidden={!modal.open}
      onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
    >
      <div className="dialog" role="dialog" aria-modal="true">
        <div className="dialog-head">
          <h2>{modal.title}</h2>
          <button className="btn" onClick={closeModal} title="Close">
            <svg className="icon"><use href="#i-x" /></svg>
          </button>
        </div>
        <div
          className="dialog-body"
          ref={bodyRef}
          tabIndex={-1}
          onWheel={(e) => e.stopPropagation()}
        >
          {modal.content}
        </div>
      </div>
    </div>
  );
}
