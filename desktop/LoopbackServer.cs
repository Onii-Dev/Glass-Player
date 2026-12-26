using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace GlassPlayer
{
    /// <summary>The player's web files, embedded in the program.</summary>
    static class WebFiles
    {
        static readonly Dictionary<string, string[]> Map = new Dictionary<string, string[]>
        {
            { "/", new[] { "index.html", "text/html; charset=utf-8" } },
            { "/callback", new[] { "index.html", "text/html; charset=utf-8" } },
            { "/app.js", new[] { "app.js", "text/javascript; charset=utf-8" } },
            { "/style.css", new[] { "style.css", "text/css; charset=utf-8" } },
        };
        public static byte[] Get(string path, out string type)
        {
            type = null;
            string[] f;
            if (!Map.TryGetValue(path, out f)) return null;
            type = f[1];
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(f[0]))
            using (var m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
        }
    }

    /// <summary>
    /// Listens on this PC only (127.0.0.1). Used while signing in, to catch Spotify's reply from
    /// the web browser, and to serve the player if the user chooses to run it in Edge.
    /// </summary>
    sealed class LoopbackServer : IDisposable
    {
        const string DonePage = "<!DOCTYPE html><meta charset=utf-8><title>Glass Player</title><body style=\"font:18px 'Segoe UI',sans-serif;background:#10181d;color:#f3f7f8;display:grid;place-items:center;height:90vh\"><p>All set. You can close this tab and go back to Glass Player.</p>";
        readonly TcpListener listener;
        readonly Action<string> onCallback;   // null = serve the whole player

        public LoopbackServer(int port, Action<string> onCallback)
        {
            this.onCallback = onCallback;
            listener = new TcpListener(IPAddress.Loopback, port) { ExclusiveAddressUse = true };
            listener.Start();
            new Thread(Accept) { IsBackground = true }.Start();
        }
        void Accept()
        {
            while (true)
            {
                TcpClient c;
                try { c = listener.AcceptTcpClient(); } catch { return; }   // stopped
                ThreadPool.QueueUserWorkItem(_ => { using (c) { try { Handle(c); } catch (IOException) { } catch (SocketException) { } } });
            }
        }
        void Handle(TcpClient c)
        {
            c.ReceiveTimeout = 15000; c.SendTimeout = 5000;
            var stream = c.GetStream();
            var text = new StringBuilder(); var buf = new byte[8192];
            while (text.ToString().IndexOf("\r\n\r\n", StringComparison.Ordinal) < 0)
            {
                int n = stream.Read(buf, 0, buf.Length);
                if (n == 0 || text.Length > 65536) return;
                text.Append(Encoding.ASCII.GetString(buf, 0, n));
            }
            var m = Regex.Match(text.ToString(), @"^GET (/[^ ?]*)(\?[^ ]*)? HTTP");
            string path = m.Groups[1].Value, query = m.Groups[2].Value, type = null;
            byte[] body = null; bool signedIn = false;
            if (m.Success && onCallback == null) body = WebFiles.Get(path, out type);
            else if (m.Success && path == "/callback" && Regex.IsMatch(query, @"[?&](code|error)="))
            { body = Encoding.UTF8.GetBytes(DonePage); type = "text/html; charset=utf-8"; signedIn = true; }
            string status = body == null ? "404 Not Found" : "200 OK";
            if (body == null) { body = Encoding.ASCII.GetBytes("Not found"); type = "text/plain"; }
            var head = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.Length +
                "\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n");
            stream.Write(head, 0, head.Length); stream.Write(body, 0, body.Length); stream.Flush();
            if (signedIn) onCallback(query);
        }
        public void Dispose() { listener.Stop(); }
    }
}
