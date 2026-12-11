import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseDocx } from '../src/ingest/parseDocx.js';
import { parsePdf } from '../src/ingest/parsePdf.js';
import { parseTextDocument } from '../src/ingest/parseText.js';
import { FIXTURES_OUT_DIR, generateAllFixtures } from './fixtures/generate.js';

describe('Document parsers against generated fixtures', () => {
  beforeAll(async () => {
    await generateAllFixtures();
  });

  it('parses policy_v1.pdf stripping headers/footers and merging multi-page table', async () => {
    const bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'policy_v1.pdf'));
    const parsed = await parsePdf(bytes);

    expect(parsed.pageCount).toBe(12);
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.outline.length).toBeGreaterThanOrEqual(2);

    const serialized = JSON.stringify(parsed.blocks);
    expect(serialized).not.toContain('ACME HR Policy');
    expect(serialized).not.toContain('Page 6 of 12');

    const tableBlock = parsed.blocks.find((b) => b.type === 'table');
    expect(tableBlock).toBeDefined();
    if (tableBlock?.type === 'table') {
      expect(tableBlock.page).toBe(6);
      expect(tableBlock.pageTo).toBe(7);
      expect(tableBlock.rows.some((r) => r[0] === 'Full-time' && r[1] === '20')).toBe(true);
      expect(tableBlock.rows.some((r) => r[0] === 'Contract' && r[1] === '0')).toBe(true);
      expect(
        tableBlock.rows.some((r) => r[0] === 'Intern' && r[2] === '' && r[3] === 'After 90 days'),
      ).toBe(true);
    }
  });

  it('detects scanned.pdf with SCANNED_PDF error', async () => {
    const bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'scanned.pdf'));
    await expect(parsePdf(bytes)).rejects.toThrow('INGEST_CODE:SCANNED_PDF');
  });

  it('extracts two-column tables end-to-end via parsePdf', async () => {
    const bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'two_column_table.pdf'));
    const parsed = await parsePdf(bytes);

    expect(parsed.pageCount).toBe(1);
    const tableBlock = parsed.blocks.find((b) => b.type === 'table');
    expect(tableBlock).toBeDefined();
    if (tableBlock?.type === 'table') {
      expect(tableBlock.rows).toEqual([
        ['Item', 'Details'],
        ['Deadline', '48 hours from brief'],
        ['Stack', 'TypeScript, Next.js, Express'],
        ['Database', 'PostgreSQL 17 with pgvector'],
      ]);
    }
  });

  it('parses contract.docx preserving headings, clause 7.3(b), and table', async () => {
    const bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'contract.docx'));
    const parsed = await parseDocx(bytes);

    expect(parsed.pageCount).toBeNull();
    expect(parsed.blocks.some((b) => b.type === 'heading' && b.text === 'Termination')).toBe(true);
    expect(
      parsed.blocks.some((b) => b.type === 'paragraph' && b.text.includes('clause 7.3(b)')),
    ).toBe(true);

    const tableBlock = parsed.blocks.find((b) => b.type === 'table');
    expect(tableBlock).toBeDefined();
    if (tableBlock?.type === 'table') {
      expect(tableBlock.rows.some((r) => r[0] === 'Kickoff Deposit' && r[1] === '$15,000')).toBe(
        true,
      );
    }
  });

  it('parses notes.md headings and markdown pipe tables', async () => {
    const bytes = await readFile(resolve(FIXTURES_OUT_DIR, 'notes.md'));
    const parsed = parseTextDocument(bytes, true);

    expect(
      parsed.blocks.some((b) => b.type === 'heading' && b.text === 'Service Environments'),
    ).toBe(true);
    const tableBlock = parsed.blocks.find((b) => b.type === 'table');
    expect(tableBlock).toBeDefined();
    if (tableBlock?.type === 'table') {
      expect(tableBlock.rows).toEqual([
        ['Environment', 'Region', 'SLA Target'],
        ['Staging', 'us-east-1', '99.5%'],
        ['Production', 'eu-west-1', '99.95%'],
      ]);
    }
  });
});
