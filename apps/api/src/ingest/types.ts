import type { OutlineRecord, WarningRecord } from '../db/schema.js';

export type Block =
  | {
      type: 'heading';
      level: 1 | 2 | 3;
      text: string;
      page?: number;
    }
  | {
      type: 'paragraph';
      text: string;
      page?: number;
    }
  | {
      type: 'table';
      rows: string[][];
      page?: number;
      pageTo?: number;
      caption?: string;
      anchors?: number[];
    };

export interface ParsedDocument {
  blocks: Block[];
  pageCount: number | null;
  warnings: WarningRecord[];
  outline: OutlineRecord[];
}
