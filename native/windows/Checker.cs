using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

internal static class Checker {
    // Same five application names as the Tayo Windows checker.
    private static readonly string[] Known = {
        "Cluely", "Interview Coder", "ParakeetAI", "Final Round AI", "LockedIn AI"
    };

    internal static string[] Match(IEnumerable<string> names) {
        var found = new HashSet<string>(names, StringComparer.OrdinalIgnoreCase);
        return Known.Where(found.Contains).ToArray();
    }

    private static string[] CurrentSessionMatches() {
        var names = new List<string>();
        using (var self = Process.GetCurrentProcess()) {
            foreach (var process in Process.GetProcesses()) {
                using (process) {
                    try {
                        if (process.SessionId == self.SessionId) names.Add(process.ProcessName);
                    } catch (InvalidOperationException) { /* Process exited since enumeration. */ }
                }
            }
        }
        return Match(names);
    }

    private static byte[] ReadBytes(Stream input, int count) {
        var result = new byte[count];
        for (int offset = 0; offset < count;) {
            int n = input.Read(result, offset, count - offset);
            if (n == 0) throw new EndOfStreamException();
            offset += n;
        }
        return result;
    }

    public static int Main(string[] args) {
        if (args.Length == 1 && args[0] == "--self-test")
            return Match(new [] {"notes", "cluely", "CLUELY", "ParakeetAI", "Cluely helper"})
                .SequenceEqual(new [] {"Cluely", "ParakeetAI"}) ? 0 : 1;
        if (args.Length < 1 || args[0] != "chrome-extension://ghdobfekknpcfipemlinhihkpmgkafki/") return 2;
        var json = new JavaScriptSerializer();
        object reply;
        try {
            var input = Console.OpenStandardInput();
            int size = BitConverter.ToInt32(ReadBytes(input, 4), 0);
            if (size < 1 || size > 256) return 2;
            var request = json.Deserialize<Dictionary<string,string>>(Encoding.UTF8.GetString(ReadBytes(input, size)));
            if (request == null || !request.ContainsKey("type") || request["type"] != "scan") return 2;
            reply = new {ok = true, matches = CurrentSessionMatches()};
        } catch { reply = new {ok = false}; }
        var bytes = Encoding.UTF8.GetBytes(json.Serialize(reply));
        var output = Console.OpenStandardOutput();
        output.Write(BitConverter.GetBytes(bytes.Length), 0, 4);
        output.Write(bytes, 0, bytes.Length);
        output.Flush();
        return 0;
    }
}
