/** Inert course rendering data; internal link tokens are resolved within an edition. */
export type Inline =
  | { type: "text" | "inlineCode"; value: string }
  | { type: "emphasis" | "strong"; children: Inline[] }
  | { type: "link"; destination: string; children: Inline[] }
  | { type: "break" };
export type Block =
  | { type: "heading"; level: 2 | 3 | 4 | 5 | 6; text: string; anchor: string }
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "code"; language: string; text: string }
  | { type: "blockquote"; blocks: Block[] }
  | { type: "thematicBreak" }
  | { type: "image"; assetId: string; alt: string; title?: string }
  | {
      type: "list";
      ordered: boolean;
      start?: number;
      items: { blocks: Block[]; checked?: boolean }[];
    }
  | { type: "table"; headers: Inline[][]; rows: Inline[][][] };
export interface SectionMapping {
  id: string;
  anchor: string;
  start: number;
  end: number;
}
