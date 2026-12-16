using ClosedXML.Excel;
using Portal.Domain.Entities;

namespace Portal.Web.Sales;

/// <summary>
/// Writes a month of sales in the station template layout: one sheet per station, titles and
/// notes at the top, then one row per day with Subsidized, Non-subsidized, Fuel cards and a
/// SUM total for every product, and a totals row.
/// </summary>
public class ExcelExporter
{
    private const int HeaderRow = 16;
    private const int LastColumn = 2 + 4 * 5;

    public byte[] Build(SalesReportSettings settings, DateOnly month, IReadOnlyList<SalesStation> stations,
        IReadOnlyDictionary<(string Code, DateOnly Date), SalesEntry> entries)
    {
        var days = DateTime.DaysInMonth(month.Year, month.Month);
        using var wb = new XLWorkbook();

        foreach (var s in stations)
        {
            var ws = wb.Worksheets.Add(SheetName(s.Code, wb));
            ws.Cell("A1").Value = settings.Title1;
            ws.Cell("A1").Style.Font.SetBold().Font.SetFontSize(14);
            ws.Cell("A2").Value = settings.Title2;
            ws.Cell("A2").Style.Font.SetBold();
            ws.Cell("A3").Value = "FS Code:"; ws.Cell("B3").Value = s.Code;
            ws.Cell("A4").Value = "FS Name:"; ws.Cell("B4").Value = s.Name;
            ws.Cell("A5").Value = "Month:"; ws.Cell("B5").Value = $"{Fmt.MonthName(month.Month)} {month.Year}";
            ws.Range("A3:A5").Style.Font.SetBold();

            var notes = settings.NoteLines;
            if (notes.Count > 0)
            {
                ws.Cell("A7").Value = "Notes:";
                ws.Cell("A7").Style.Font.SetBold();
                for (var i = 0; i < Math.Min(6, notes.Count); i++) ws.Cell(8 + i, 1).Value = notes[i];
            }

            for (var p = 0; p < Products.All.Count; p++)
            {
                var c1 = 3 + p * 4;
                var range = ws.Range(HeaderRow - 1, c1, HeaderRow - 1, c1 + 3).Merge();
                range.Value = Products.All[p].Name;
                range.Style.Font.SetBold().Alignment.SetHorizontal(XLAlignmentHorizontalValues.Center);
            }

            var headers = new List<string> { "Date", "Day" };
            foreach (var _ in Products.All) headers.AddRange([.. Products.Columns, "Total sales"]);
            for (var i = 0; i < headers.Count; i++)
            {
                var c = ws.Cell(HeaderRow, i + 1);
                c.Value = headers[i];
                c.Style.Font.SetBold()
                    .Alignment.SetHorizontal(XLAlignmentHorizontalValues.Center)
                    .Alignment.SetWrapText()
                    .Fill.SetBackgroundColor(XLColor.FromHtml("#E6EEF0"));
            }

            for (var day = 1; day <= days; day++)
            {
                var r = HeaderRow + day;
                var date = new DateOnly(month.Year, month.Month, day);
                var e = entries.GetValueOrDefault((s.Code, date));
                ws.Cell(r, 1).Value = day;
                ws.Cell(r, 2).Value = Fmt.DayShort(date);
                for (var p = 0; p < Products.All.Count; p++)
                {
                    var c1 = 3 + p * 4;
                    var line = e?.Line(Products.All[p].Key);
                    for (var j = 0; j < 3; j++)
                        if (line != null && line[j] != 0) ws.Cell(r, c1 + j).Value = line[j];
                    var total = ws.Cell(r, c1 + 3);
                    total.FormulaA1 = $"SUM({Col(c1)}{r}:{Col(c1 + 2)}{r})";
                    total.Style.Font.SetBold();
                }
            }

            var tr = HeaderRow + 1 + days;
            ws.Cell(tr, 1).Value = "Total";
            ws.Cell(tr, 1).Style.Font.SetBold();
            for (var c = 3; c <= LastColumn; c++)
            {
                ws.Cell(tr, c).FormulaA1 = $"SUM({Col(c)}{HeaderRow + 1}:{Col(c)}{tr - 1})";
                ws.Cell(tr, c).Style.Font.SetBold();
            }

            var table = ws.Range(HeaderRow - 1, 1, tr, LastColumn);
            table.Style.Border.SetOutsideBorder(XLBorderStyleValues.Thin).Border.SetInsideBorder(XLBorderStyleValues.Thin);
            ws.Range(HeaderRow + 1, 3, tr, LastColumn).Style.NumberFormat.Format = "#,##0";

            ws.Column(1).Width = 8;
            ws.Column(2).Width = 7;
            for (var c = 3; c <= LastColumn; c++) ws.Column(c).Width = 13;
            ws.Row(HeaderRow).Height = 32;
            ws.SheetView.Freeze(HeaderRow, 2);
        }

        if (stations.Count == 0) wb.Worksheets.Add("No stations");

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public static string FileName(string? stationCode, DateOnly month) =>
        $"Sales data {(string.IsNullOrEmpty(stationCode) ? "all stations" : stationCode)} {Fmt.MonthName(month.Month)} {month.Year}.xlsx";

    private static string Col(int c) => XLHelper.GetColumnLetterFromNumber(c);

    private static string SheetName(string code, XLWorkbook wb)
    {
        var clean = new string(code.Where(ch => !"[]:*?/\\".Contains(ch)).ToArray());
        if (clean.Length == 0) clean = "Station";
        var name = clean.Length > 31 ? clean[..31] : clean;
        for (var n = 2; wb.Worksheets.Contains(name); n++)
            name = (clean.Length > 27 ? clean[..27] : clean) + " (" + n + ")";
        return name;
    }
}
