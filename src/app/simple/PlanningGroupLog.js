"use client";

import { useState } from "react";
import { ChevronRight, Eye, EyeOff, PencilLine, Unlink } from "lucide-react";
import { MAX_PLANNING_GROUP_NAME_LENGTH } from "@/lib/xray/planningGroups";
import styles from "./PlanningGroupLog.module.css";

function GroupRow({
  group,
  memberLabels,
  selectedKey,
  onSelectMember,
  onRename,
  onToggleHidden,
  onUngroup,
}) {
  const [draftName, setDraftName] = useState(null);
  const hidden = group.visibleCount === 0;

  return (
    <details className={styles.group}>
      <summary>
        <ChevronRight size={17} aria-hidden="true" />
        <span>
          <strong>{group.name}</strong>
          <small>
            {group.members.length} objek
            {hidden && " · Tersembunyi"}
          </small>
        </span>
      </summary>
      <div className={styles.content}>
        <div className={styles.actions}>
          <button type="button" onClick={() => setDraftName(group.name)}>
            <PencilLine size={14} aria-hidden="true" /> Ganti nama
          </button>
          <button
            type="button"
            onClick={() => onToggleHidden(group.id, !hidden)}
          >
            {hidden ? (
              <Eye size={14} aria-hidden="true" />
            ) : (
              <EyeOff size={14} aria-hidden="true" />
            )}
            {hidden ? "Tampilkan" : "Sembunyikan"}
          </button>
          <button type="button" onClick={() => onUngroup(group)}>
            <Unlink size={14} aria-hidden="true" /> Lepas grup
          </button>
        </div>
        {draftName !== null && (
          <form
            className={styles.rename}
            onSubmit={(event) => {
              event.preventDefault();
              if (onRename(group.id, draftName)) setDraftName(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                setDraftName(null);
              }
            }}
          >
            <label>
              Nama grup
              <input
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                maxLength={MAX_PLANNING_GROUP_NAME_LENGTH}
                autoFocus
                required
              />
            </label>
            <div className={styles.actions}>
              <button type="submit" disabled={!draftName.trim()}>
                Simpan nama
              </button>
              <button type="button" onClick={() => setDraftName(null)}>
                Batal
              </button>
            </div>
          </form>
        )}
        <ul className={styles.members} aria-label={`Anggota ${group.name}`}>
          {group.members.map((member) => {
            const type = memberLabels[member.kind];
            return (
              <li key={member.key}>
                <button
                  type="button"
                  className={styles.member}
                  aria-current={member.key === selectedKey ? "true" : undefined}
                  disabled={member.hidden}
                  onClick={() => onSelectMember(member)}
                >
                  <span>{member.name || `${type} #${member.id}`}</span>
                  <small>
                    {type}
                    {member.hidden && " · Tersembunyi"}
                  </small>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}

export default function PlanningGroupLog({ groups, ...rowProps }) {
  if (!groups.length)
    return <p className={styles.empty}>Belum ada grup objek.</p>;

  return (
    <div className={styles.groups}>
      {groups.map((group) => (
        <GroupRow key={group.id} group={group} {...rowProps} />
      ))}
    </div>
  );
}
