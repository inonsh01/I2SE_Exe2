/** Saves a table (rows of text, first row is the header) as an Excel file. The library loads only when needed. */
export async function downloadXlsx(filename, table) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const data = table.map((row, i) => row.map((value) => (i === 0 ? { value, fontWeight: "bold" } : { value })));
  const widths = table[0].map((_, c) => ({ width: Math.min(40, Math.max(10, ...table.map((r) => String(r[c] ?? "").length + 2))) }));
  await writeXlsxFile(data, { fileName: filename, columns: widths, rightToLeft: false });
}
