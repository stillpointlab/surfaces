import {
  DEFAULT_CSV_LIMITS,
  parseCsv,
  serializeCsv,
  type CsvParseResult,
  type CsvSourceStyle,
} from '../csv';
import { parseSheetDocument, serializeSheetDocument, splitSheetDocument } from '../document';
import {
  snapshotSheetPresentation,
  validateSheetPresentation,
  type SheetContentOptions,
  type SheetPresentation,
  type SheetPresentationIssue,
} from '../presentation/presentation';

export type SheetPresentationOverride = SheetPresentation | null | undefined;

export interface SheetEditorSourceSession {
  readonly kind: 'csv' | 'document';
  readonly originalSource: string;
  readonly model: CsvParseResult;
  readonly baselineRows: readonly (readonly string[])[];
  readonly embeddedPresentation: SheetPresentation;
  readonly presentationOverride: SheetPresentationOverride;
  readonly presentationIssues: readonly SheetPresentationIssue[];
  readonly editable: boolean;
  serialize(rows: readonly (readonly string[])[], embeddedPresentation: SheetPresentation): string;
  serializeRowsForLimit(rows: readonly (readonly string[])[]): string;
  validateCandidate(
    rows: readonly (readonly string[])[],
    embeddedPresentation: SheetPresentation
  ): boolean;
}

const DEFAULT_SOURCE_STYLE: CsvSourceStyle = {
  bom: false,
  lineEnding: '\r\n',
  finalRecordTerminated: false,
};

export function createCsvSourceSession(
  source: string,
  options: SheetContentOptions = {}
): SheetEditorSourceSession {
  const model = parseCsv(source);
  const baselineRows = model.ok ? snapshotRows(model.rows) : [];
  const sourceStyle = model.ok ? { ...model.sourceStyle } : { ...DEFAULT_SOURCE_STYLE };
  const presentationOverride = snapshotPresentationOverride(options.presentation);
  const serializeRows = (rows: readonly (readonly string[])[]): string =>
    serializeCsv(rows, {
      bom: sourceStyle.bom,
      lineEnding: sourceStyle.lineEnding,
      terminateFinalRecord: sourceStyle.finalRecordTerminated,
      escapeFormulas: false,
    });

  return {
    kind: 'csv',
    originalSource: source,
    model,
    baselineRows,
    embeddedPresentation: {},
    presentationOverride,
    presentationIssues: [],
    editable: model.ok && !model.truncated,
    serialize(rows): string {
      if (rowsEqual(rows, baselineRows)) return source;
      return serializeRows(rows);
    },
    serializeRowsForLimit: serializeRows,
    validateCandidate(rows): boolean {
      const reparsed = parseCsv(serializeRows(rows), DEFAULT_CSV_LIMITS);
      return reparsed.ok && !reparsed.truncated && rowsEqual(reparsed.rows, rows);
    },
  };
}

export function createDocumentSourceSession(
  source: string,
  options: SheetContentOptions = {}
): SheetEditorSourceSession {
  const presentationOverride = snapshotPresentationOverride(options.presentation);
  const parsed = parseSheetDocument(source, { csvLimits: DEFAULT_CSV_LIMITS });
  if (!parsed.ok) {
    return {
      kind: 'document',
      originalSource: source,
      model: {
        ok: false,
        error: { code: 'invalid_csv', message: parsed.error.message },
      },
      baselineRows: [],
      embeddedPresentation: {},
      presentationOverride,
      presentationIssues: [],
      editable: false,
      serialize: () => source,
      serializeRowsForLimit: () => '',
      validateCandidate: () => false,
    };
  }

  const model = snapshotSuccessfulModel(parsed.document.data);
  const baselineRows = snapshotRows(model.rows);
  const parsedPresentation = snapshotSheetPresentation(parsed.document.presentation);
  const validation = validateSheetPresentation(parsedPresentation, {
    rows: model.rows,
    totalRows: model.totalRows,
    maxColumns: model.maxColumns,
    headerRow: false,
  });
  const embeddedPresentation = validation.ok ? validation.presentation : parsedPresentation;
  const editable = !model.truncated && validation.ok;
  const lineEnding = source.startsWith('---\r\n') ? '\r\n' : '\n';
  // The body is written as it was found: its own line ending, where it has a
  // row's end to read one from (a body of one unended row takes the
  // envelope's), and its final newline or none.
  const bodyStyle = model.sourceStyle;
  const bodyLineEnding =
    model.totalRows > 1 || bodyStyle.finalRecordTerminated ? bodyStyle.lineEnding : lineEnding;
  const terminateFinalRecord = bodyStyle.finalRecordTerminated;
  const serializeRows = (rows: readonly (readonly string[])[]): string =>
    serializeCsv(rows, {
      lineEnding: bodyLineEnding,
      terminateFinalRecord,
      bom: false,
      escapeFormulas: false,
    });
  // The envelope's own text. It is written back as it is while it still says
  // what the editor holds, so a comment, the order of its keys and their
  // spelling stay; a change to the presentation writes the envelope anew. "Still
  // says" is asked of these rows: a file may spell its presentation in more
  // rules than the editor holds, and a rule that fitted the rows as they were
  // may not fit them now.
  const envelope = splitSheetDocument(source)?.envelope ?? null;
  const keepsEnvelope = (
    rows: readonly (readonly string[])[],
    currentPresentation: SheetPresentation
  ): boolean => {
    if (envelope === null) return false;
    const read = validateSheetPresentation(parsedPresentation, {
      rows,
      totalRows: rows.length,
      maxColumns: rows.reduce((maximum, row) => Math.max(maximum, row.length), 0),
      headerRow: false,
    });
    return read.ok && presentationsEqual(read.presentation, currentPresentation);
  };
  const write = (
    rows: readonly (readonly string[])[],
    currentPresentation: SheetPresentation,
    kept = keepsEnvelope(rows, currentPresentation)
  ): string =>
    kept
      ? `${envelope ?? ''}${serializeRows(rows)}`
      : serializeSheetDocument(
          { format: 'csv', rows, presentation: currentPresentation },
          { lineEnding, bodyLineEnding, terminateFinalRecord }
        );

  return {
    kind: 'document',
    originalSource: source,
    model,
    baselineRows,
    embeddedPresentation,
    presentationOverride,
    presentationIssues: validation.ok ? [] : validation.issues,
    editable,
    serialize(rows, currentPresentation): string {
      if (
        (rowsEqual(rows, baselineRows) &&
          presentationsEqual(currentPresentation, embeddedPresentation)) ||
        !editable
      ) {
        return source;
      }
      return write(rows, currentPresentation);
    },
    serializeRowsForLimit: serializeRows,
    validateCandidate(rows, currentPresentation): boolean {
      try {
        // A kept envelope reads as it read before, and `keepsEnvelope` has read
        // it against these rows; one written anew is read back here.
        const kept = keepsEnvelope(rows, currentPresentation);
        const candidate = write(rows, currentPresentation, kept);
        const reparsed = parseSheetDocument(candidate, { csvLimits: DEFAULT_CSV_LIMITS });
        return (
          reparsed.ok &&
          !reparsed.document.data.truncated &&
          rowsEqual(reparsed.document.data.rows, rows) &&
          (kept || presentationsEqual(reparsed.document.presentation, currentPresentation))
        );
      } catch {
        return false;
      }
    },
  };
}

export function snapshotPresentationOverride(
  presentation: SheetPresentationOverride
): SheetPresentationOverride {
  if (presentation === null || presentation === undefined) return presentation;
  return snapshotSheetPresentation(presentation);
}

function snapshotRows(rows: readonly (readonly string[])[]): string[][] {
  return rows.map((row) => [...row]);
}

function snapshotSuccessfulModel(
  model: Extract<CsvParseResult, { ok: true }>
): Extract<CsvParseResult, { ok: true }> {
  return {
    ...model,
    rows: snapshotRows(model.rows),
    sourceStyle: { ...model.sourceStyle },
  };
}

function rowsEqual(
  left: readonly (readonly string[])[],
  right: readonly (readonly string[])[]
): boolean {
  if (left.length !== right.length) return false;
  return left.every(
    (row, rowIndex) =>
      row.length === right[rowIndex].length &&
      row.every((value, columnIndex) => value === right[rowIndex][columnIndex])
  );
}

function presentationsEqual(left: SheetPresentation, right: SheetPresentation): boolean {
  const leftMerges = sortedMerges(left);
  const rightMerges = sortedMerges(right);
  if (leftMerges.length !== rightMerges.length) return false;
  if (
    !leftMerges.every((range, index) => {
      const other = rightMerges[index];
      return (
        other !== undefined &&
        range.startRow === other.startRow &&
        range.endRow === other.endRow &&
        range.startColumn === other.startColumn &&
        range.endColumn === other.endColumn
      );
    })
  )
    return false;
  return (
    JSON.stringify(left.formats ?? []) === JSON.stringify(right.formats ?? []) &&
    JSON.stringify(left.alignments ?? []) === JSON.stringify(right.alignments ?? []) &&
    JSON.stringify(left.valueFormats ?? []) === JSON.stringify(right.valueFormats ?? [])
  );
}

function sortedMerges(presentation: SheetPresentation) {
  return [...(presentation.merges ?? [])].sort(
    (left, right) =>
      left.startRow - right.startRow ||
      left.startColumn - right.startColumn ||
      left.endRow - right.endRow ||
      left.endColumn - right.endColumn
  );
}
