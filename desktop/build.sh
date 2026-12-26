#!/bin/sh
# Builds GlassPlayer-Setup.exe on Linux. Needs dotnet-sdk-8.0 and nsis.
set -e
cd "$(dirname "$0")"
rm -rf out
dotnet build -c Release -o out --nologo -v q
[ -f out/WebView2Loader.dll ] || cp out/runtimes/win-x64/native/WebView2Loader.dll out/
VERSION=$(sed -n 's:.*<Version>\(.*\)</Version>.*:\1:p' GlassPlayer.csproj)
makensis -V2 -DVERSION="$VERSION" installer.nsi
echo "$VERSION $(sha256sum ../GlassPlayer-Setup.exe | cut -d' ' -f1)" > ../latest.txt
rm -rf bin obj
