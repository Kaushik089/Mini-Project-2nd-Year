import { useEffect, useId, useRef, useState } from 'react';

export default function ScrollSelect({
  id,
  value,
  options,
  placeholder = 'Select an option',
  disabled = false,
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const suppressClickRef = useRef(false);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [open]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, highlightedIndex]);

  function openMenu(initialIdx) {
    if (disabled || options.length === 0) return;
    const selectedIdx = options.findIndex((opt) => opt.value === value);
    const resolvedIdx =
      typeof initialIdx === 'number' ? initialIdx : selectedIdx >= 0 ? selectedIdx : 0;
    setHighlightedIndex(resolvedIdx);
    setOpen(true);
  }

  function closeMenu(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function selectOption(opt, restoreFocus = false) {
    onChange(opt.value);
    closeMenu(restoreFocus);
  }

  function blockPhantomClick() {
    suppressClickRef.current = true;
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 60);
  }

  function handleKeyDown(e) {
    if (disabled || options.length === 0) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (e.key === 'Enter' || e.key === ' ') blockPhantomClick();
        openMenu();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const selectedIdx = options.findIndex((opt) => opt.value === value);
        openMenu(selectedIdx >= 0 ? selectedIdx : options.length - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        openMenu(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        openMenu(options.length - 1);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < options.length - 1 ? prev + 1 : options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHighlightedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setHighlightedIndex(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      blockPhantomClick();
      if (highlightedIndex >= 0 && highlightedIndex < options.length) {
        selectOption(options[highlightedIndex], true);
      } else {
        closeMenu(true);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  }

  function handleTriggerKeyUp(e) {
    if (e.key === ' ') {
      e.preventDefault();
    }
  }

  const selectedLabel = options.find((opt) => opt.value === value)?.label || placeholder;
  const activeOptionId =
    open && highlightedIndex >= 0 && highlightedIndex < options.length
      ? `${listboxId}-opt-${highlightedIndex}`
      : undefined;

  return (
    <div className="custom-select" ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className={`custom-select-trigger ${!value ? 'custom-select-placeholder' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        disabled={disabled}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          if (open) closeMenu(false);
          else openMenu();
        }}
        onKeyUp={handleTriggerKeyUp}
      >
        <span>{selectedLabel}</span>
        <svg
          className={`chevron-icon ${open ? 'chevron-open' : ''}`}
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5 7.5L10 12.5L15 7.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div id={listboxId} className="custom-select-menu" role="listbox" aria-labelledby={id}>
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIndex;
            return (
              <button
                key={opt.value}
                id={`${listboxId}-opt-${idx}`}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                tabIndex={-1}
                role="option"
                aria-selected={isSelected}
                className={`custom-select-option ${isSelected ? 'is-selected' : ''} ${
                  isHighlighted ? 'is-highlighted' : ''
                }`}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => selectOption(opt, true)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
