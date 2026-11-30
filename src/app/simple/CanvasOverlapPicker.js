"use client";

import { useEffect, useRef } from "react";
import { Check, Link2, Plus, X } from "lucide-react";
import styles from "./CanvasOverlapPicker.module.css";

export default function CanvasOverlapPicker({
  items,
  selectedKeys,
  onSelect,
  onToggle,
  onGroup,
  onDismiss,
}) {
  const panel = useRef(null);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      ref={panel}
      className={styles.picker}
      role="dialog"
      aria-label="Objek bertumpuk"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onDismiss();
      }}
    >
      <header className={styles.header}>
        <div>
          <h2>Objek bertumpuk</h2>
          <small>Pilih objek atau tambahkan ke grup.</small>
        </div>
        <button
          type="button"
          aria-label="Tutup pemilih objek"
          onClick={onDismiss}
        >
          <X size={19} aria-hidden="true" />
        </button>
      </header>

      <ul className={styles.items}>
        {items.map((item) => {
          const selected = selectedKeys.includes(item.key);
          return (
            <li key={item.key} className={styles.row}>
              <button
                type="button"
                className={styles.object}
                onClick={() => onSelect(item)}
              >
                <strong>{item.name}</strong>
                <span>{item.detail}</span>
              </button>
              {item.groupable && (
                <button
                  type="button"
                  className={styles.toggle}
                  aria-label={`Pilihan grup: ${item.name}`}
                  aria-pressed={selected}
                  onClick={() => onToggle(item.key)}
                >
                  {selected ? (
                    <Check size={18} aria-hidden="true" />
                  ) : (
                    <Plus size={18} aria-hidden="true" />
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {selectedKeys.length > 0 && (
        <footer className={styles.footer}>
          <span role="status">{selectedKeys.length} dipilih</span>
          {selectedKeys.length > 1 && (
            <button type="button" onClick={onGroup}>
              <Link2 size={17} aria-hidden="true" /> Grup
            </button>
          )}
        </footer>
      )}
    </section>
  );
}
