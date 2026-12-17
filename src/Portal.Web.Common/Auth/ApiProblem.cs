using System.Data.Common;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Portal.Infrastructure.Data;

namespace Portal.Web.Auth;

/// <summary>
/// What went wrong with an API request, in words a person can act on. Sent with a 500 or 503 so the page can show
/// the cause, what to do, and a reference that matches the server log. <c>Error</c> keeps the old one-line message
/// for callers that only read that.
/// </summary>
public record ApiProblemResponse(string Error, ApiProblem Problem);

/// <param name="Kind">not_set_up, unreachable, timeout or unexpected.</param>
/// <param name="Database">Admin, Bill of Lading or Daily Sales, when the problem is in a database.</param>
/// <param name="File">The SQLite file name, in Development only.</param>
public record ApiProblem(
    string Kind,
    string Title,
    string Message,
    string? Database,
    string? File,
    string Reference,
    DateTimeOffset Time);

public static partial class ApiProblems
{
    private static readonly (Type Context, string Name)[] Databases =
    [
        (typeof(SalesDbContext), "Daily Sales"),
        (typeof(BolDbContext), "Bill of Lading"),
        (typeof(PortalDbContext), "Admin"),
    ];

    /// <summary>A short code to quote to support, such as ERR-7F3K2. It is written to the log with the error.</summary>
    public static string NewReference()
    {
        const string alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
        Span<char> chars = stackalloc char[5];
        for (var i = 0; i < chars.Length; i++)
            chars[i] = alphabet[RandomNumberGenerator.GetInt32(alphabet.Length)];
        return "ERR-" + new string(chars);
    }

    public static ApiProblem Describe(Exception ex, HttpContext context, string reference, bool isDevelopment)
    {
        var time = DateTimeOffset.UtcNow;
        var kind = Classify(ex);
        if (kind is null)
        {
            return new ApiProblem("unexpected", "Something went wrong",
                "The server couldn't finish this request. Try again in a moment. If it keeps happening, share the reference below with support.",
                null, null, reference, time);
        }

        var (name, file) = FindDatabase(ex, context);
        var label = name ?? "The database";
        var subject = name ?? "the database";
        if (!isDevelopment) file = null;

        return kind switch
        {
            "not_set_up" => new ApiProblem(kind, $"{label} isn't set up yet",
                name is "Daily Sales" or "Bill of Lading"
                    ? $"The {name} database has no tables yet, so there is nothing to show. Start the {name} app once, or restart Admin, and this page will fill in."
                    : $"{Capitalize(subject)} has no tables yet, so there is nothing to show. Restart the app so it can set them up.",
                name, file, reference, time),
            "timeout" => new ApiProblem(kind, $"{label} is taking too long",
                $"{Capitalize(subject)} didn't answer in time. It may be busy. Try again in a moment.",
                name, file, reference, time),
            _ => new ApiProblem(kind, $"Can't reach {subject}",
                $"The server couldn't connect to {subject}. Check that the database server is running and reachable, then try again.",
                name, file, reference, time),
        };
    }

    public static int StatusFor(ApiProblem problem) =>
        problem.Kind is "unreachable" or "timeout" or "not_set_up"
            ? StatusCodes.Status503ServiceUnavailable
            : StatusCodes.Status500InternalServerError;

    private static string? Classify(Exception ex)
    {
        for (var e = (Exception?)ex; e is not null; e = e.InnerException)
        {
            if (e is TimeoutException) return "timeout";
            if (e is DbException db)
            {
                var msg = db.Message;
                if (MissingTable().IsMatch(msg)) return "not_set_up";
                if (msg.Contains("timeout", StringComparison.OrdinalIgnoreCase)
                    || msg.Contains("timed out", StringComparison.OrdinalIgnoreCase)) return "timeout";
                return "unreachable";
            }
        }
        return null;
    }

    /// <summary>Works out which database failed: by the missing table's name when there is one, else by the URL.</summary>
    private static (string? Name, string? File) FindDatabase(Exception ex, HttpContext context)
    {
        var services = context.RequestServices;
        string? table = null;
        for (var e = (Exception?)ex; e is not null && table is null; e = e.InnerException)
        {
            var m = TableName().Match(e.Message);
            if (m.Success) table = m.Groups["t"].Value.Trim('"', '\'', '`', '[', ']');
            if (table is not null && table.Contains('.')) table = table[(table.LastIndexOf('.') + 1)..];
        }

        if (table is not null)
        {
            foreach (var (type, name) in Databases)
            {
                if (services.GetService(type) is not DbContext db) continue;
                if (db.Model.GetEntityTypes().Any(t => string.Equals(t.GetTableName(), table, StringComparison.OrdinalIgnoreCase)))
                    return (name, FileOf(db));
            }
        }

        var path = context.Request.Path.Value ?? "";
        var byPath = path.Contains("/sales", StringComparison.OrdinalIgnoreCase) ? typeof(SalesDbContext)
            : path.Contains("/bol", StringComparison.OrdinalIgnoreCase) || path.Contains("/document", StringComparison.OrdinalIgnoreCase) ? typeof(BolDbContext)
            : null;
        if (byPath is not null && services.GetService(byPath) is DbContext ctx)
            return (Databases.First(d => d.Context == byPath).Name, FileOf(ctx));
        return (null, null);
    }

    private static string? FileOf(DbContext db)
    {
        try
        {
            if (!db.Database.IsSqlite()) return null;
            var source = new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder(db.Database.GetConnectionString()).DataSource;
            return string.IsNullOrEmpty(source) ? null : Path.GetFileName(source);
        }
        catch
        {
            return null;
        }
    }

    private static string Capitalize(string s) => s.Length == 0 ? s : char.ToUpperInvariant(s[0]) + s[1..];

    // SQLite "no such table", SQL Server "Invalid object name", Postgres "relation ... does not exist", MySQL "Table ... doesn't exist".
    [GeneratedRegex(@"no such table|invalid object name|relation .* does not exist|table .* doesn't exist", RegexOptions.IgnoreCase)]
    private static partial Regex MissingTable();

    [GeneratedRegex(@"(?:no such table:\s*|invalid object name\s*|relation\s+|table\s+)(?<t>[""'`\[]?[\w.]+[""'`\]]?)", RegexOptions.IgnoreCase)]
    private static partial Regex TableName();
}
