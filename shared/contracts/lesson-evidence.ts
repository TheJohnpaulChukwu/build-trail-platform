// Evidence is plain text with the same strict wire contract as a lesson note.
export {
  SaveNoteCommandSchema as SaveEvidenceCommandSchema,
  SaveNoteResultSchema as SaveEvidenceResultSchema,
  type SaveNoteCommand as SaveEvidenceCommand,
  type SaveNoteResult as SaveEvidenceResult,
} from "./lesson-notes.js";
