import { useEffect, useRef, type MouseEvent } from 'react';
import { asset, Pixel } from './Visual';

export type ModalContent = { title: string; description: string; image: string };

export function Modal({ content, onClose }: { content: ModalContent | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const open = content !== null;
  useEffect(() => {
    const el = dialog.current;
    if (!el || !open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    return () => {
      if (el.open) el.close();
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);
  function clickBackdrop(e: MouseEvent<HTMLDialogElement>) {
    if (e.target !== e.currentTarget) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose();
  }
  return <dialog ref={dialog} aria-labelledby="modal-title" aria-describedby="modal-description" onClick={clickBackdrop} onCancel={e => { e.preventDefault(); onClose(); }}>
    {content && <><img src={asset(`${content.image}.webp`)} alt="" /><h2 id="modal-title"><Pixel>{content.title}</Pixel></h2><p id="modal-description">{content.description}</p><button ref={closeButton} className="button close" onClick={onClose}>Fechar</button></>}
  </dialog>;
}
