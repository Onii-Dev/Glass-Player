using System;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace GlassPlayer
{
    /// <summary>Finds and downloads new versions from the project's GitHub releases.</summary>
    sealed class Updater
    {
        public const string Releases = "https://github.com/Onii-Dev/Glass-Player/releases";
        static readonly HttpClient Http = MakeClient();
        readonly string releases, folder;
        readonly Version current;
        string hash;
        public Version Found { get; private set; }

        public Updater(string releases, Version current, string folder)
        {
            this.releases = releases; this.current = new Version(current.Major, current.Minor, current.Build); this.folder = folder;
        }
        static HttpClient MakeClient()
        {
            var c = new HttpClient { Timeout = TimeSpan.FromSeconds(60), MaxResponseContentBufferSize = 100 * 1024 * 1024 };
            c.DefaultRequestHeaders.UserAgent.ParseAdd("GlassPlayer");
            return c;
        }

        /// <summary>latest.txt holds the version number and the installer's SHA-256.</summary>
        public async Task<bool> Check()
        {
            var text = await Http.GetStringAsync(releases + "/latest/download/latest.txt");
            var m = Regex.Match(text, @"\A(\d{1,5}\.\d{1,5}\.\d{1,5})\s+([0-9a-f]{64})\s*\z");
            if (!m.Success) throw new InvalidDataException("The update information wasn't readable.");
            var v = new Version(m.Groups[1].Value);
            if (v <= current) { Found = null; return false; }
            hash = m.Groups[2].Value; Found = v;
            return true;
        }

        /// <summary>Downloads the version Check found and returns the installer's path, once its contents have been verified.</summary>
        public async Task<string> Download()
        {
            if (Found == null) throw new InvalidOperationException("There is no update to install.");
            var bytes = await Http.GetByteArrayAsync(releases + "/download/v" + Found + "/GlassPlayer-Setup.exe");
            using (var sha = SHA256.Create())
                if (BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant() != hash)
                    throw new InvalidDataException("The download was damaged, so it wasn't installed.");
            Directory.CreateDirectory(folder);
            var path = Path.Combine(folder, "GlassPlayer-Setup.exe");
            File.WriteAllBytes(path, bytes);
            return path;
        }
    }
}
