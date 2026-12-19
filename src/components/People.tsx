import { useState, type CSSProperties, type FormEvent } from 'react';
import { personColor } from '../lib/colors';
import type { Person } from '../lib/split';

interface Props {
  people: Person[];
  onAdd: (name: string) => void;
  onRemove: (id: string) => void;
}

export function People({ people, onAdd, onRemove }: Props) {
  const [name, setName] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setName('');
  };

  return (
    <section className="card" aria-labelledby="people-title">
      <header className="card__head">
        <span className="step">1</span>
        <h2 id="people-title">Siapa saja yang ikut?</h2>
      </header>

      <form className="row" onSubmit={submit}>
        <label className="sr-only" htmlFor="person-name">
          Nama
        </label>
        <input
          id="person-name"
          className="input"
          placeholder="Nama teman"
          value={name}
          maxLength={24}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn btn--dark" type="submit">
          Tambah
        </button>
      </form>

      {people.length > 0 ? (
        <ul className="people">
          {people.map((person, i) => (
            <li key={person.id} className="person" style={{ '--c': personColor(i) } as CSSProperties}>
              <span className="person__dot" aria-hidden="true">
                {person.name.charAt(0).toUpperCase()}
              </span>
              {person.name}
              <button
                className="person__remove"
                type="button"
                aria-label={`Hapus ${person.name}`}
                onClick={() => onRemove(person.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Masukkan nama satu per satu, termasuk kamu sendiri.</p>
      )}
    </section>
  );
}
