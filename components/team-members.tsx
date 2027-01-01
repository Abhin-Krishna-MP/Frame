"use client";

import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { CinematicButton } from "./motion";

export function readTeamMembers(data: FormData) {
  return data.getAll("members").map(value => String(value).trim()).filter(Boolean);
}

export function TeamMembers({ members = [], limits = [1, 30] }: { members?: string[]; limits?: [number, number] }) {
  const [min, max] = limits;
  const initialCount = Math.max(members.length, min - 1);
  const [rows, setRows] = useState(() => Array.from({ length: initialCount }, (_, id) => ({ id, name: members[id] ?? "" })));
  const nextId = useRef(initialCount);
  const newRow = useRef<number | null>(null);
  return <fieldset className="form-stack team-member-fields">
    <legend>Additional members</legend>
    <small className="form-note">Team size {min === max ? min : `${min}–${max}`}, including the leader.</small>
    {rows.map(({ id, name }, index) => <div className="team-member-row" key={id}>
      <label>Member {index + 1} name<input name="members" defaultValue={name} maxLength={90} required={index < min - 1}
        ref={input => {
          if (!input || newRow.current !== id) return;
          newRow.current = null;
          input.focus();
        }}/></label>
      <CinematicButton type="button" variant="secondary" aria-label={`Remove member ${index + 1}`} disabled={rows.length <= min - 1}
        onClick={() => setRows(previous => previous.filter(row => row.id !== id))}><X size={16}/></CinematicButton>
    </div>)}
    {max > 1 && <CinematicButton type="button" variant="secondary" disabled={rows.length >= max - 1}
      onClick={() => {
        const id = nextId.current++;
        newRow.current = id;
        setRows(previous => [...previous, { id, name: "" }]);
      }}><Plus size={16}/> Add Member</CinematicButton>}
  </fieldset>;
}
