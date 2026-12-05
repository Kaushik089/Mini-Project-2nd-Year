import { useEffect, useId, useRef } from 'react';

export default function PhotoDialog({ photo, onClose }) {
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (photo) {
      if (!dialog.open) {
        dialog.showModal();
      }
      closeBtnRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [photo]);

  return (
    <dialog
      ref={dialogRef}
      className="photo-dialog"
      aria-labelledby={photo ? titleId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      {photo && (
        <div className="dialog-body">
          <div className="dialog-head">
            <strong id={titleId}>{photo.title}</strong>
            <button ref={closeBtnRef} type="button" className="btn btn-outline" onClick={onClose}>
              Close
            </button>
          </div>
          <img src={photo.src} alt={photo.title} className="dialog-img" />
        </div>
      )}
    </dialog>
  );
}
