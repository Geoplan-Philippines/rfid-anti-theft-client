/** An EPC prefix the gate ignores. A tag whose EPC starts with it never alarms. */
export interface IgnoredPrefix {
  id: string;
  prefix: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveIgnoredPrefixInput {
  prefix: string;
  note: string | null;
}

export const IGNORED_PREFIX_MAX_LENGTH = 24;
export const IGNORED_PREFIX_NOTE_MAX_LENGTH = 120;
/** Shown for a non-hex prefix in the form, and for a 400 that carries no message. */
export const IGNORED_PREFIX_HEX_ERROR = 'Use hexadecimal characters only (0-9, A-F).';
