Unicode true
!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
Name "Glass Player"
OutFile "..\GlassPlayer-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Glass Player"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\GlassPlayer"
!define MUI_ICON "app.ico"
!define MUI_UNICON "app.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\GlassPlayer.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Asks a running copy to close, then waits up to 15 seconds until its file can be replaced.
!macro CloseApp
  nsExec::Exec 'taskkill /IM GlassPlayer.exe'
  Pop $0
  ${If} ${FileExists} "$INSTDIR\GlassPlayer.exe"
    StrCpy $1 0
    ${Do}
      ClearErrors
      FileOpen $0 "$INSTDIR\GlassPlayer.exe" a
      ${IfNot} ${Errors}
        FileClose $0
        ${ExitDo}
      ${EndIf}
      IntOp $1 $1 + 1
      ${If} $1 == 8   ; a copy hidden in the tray may not hear the polite request
        nsExec::Exec 'taskkill /F /IM GlassPlayer.exe'
        Pop $0
      ${EndIf}
      ${If} $1 > 30
        MessageBox MB_OK "Glass Player is still open. Close it, then try again." /SD IDOK
        SetErrorLevel 1
        Quit
      ${EndIf}
      Sleep 500
    ${Loop}
  ${EndIf}
!macroend

Section
  !insertmacro CloseApp
  SetOutPath "$INSTDIR"
  File "out\GlassPlayer.exe"
  File "out\GlassPlayer.exe.config"
  File "out\Microsoft.Web.WebView2.Core.dll"
  File "out\Microsoft.Web.WebView2.WinForms.dll"
  File "out\WebView2Loader.dll"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Glass Player.lnk" "$INSTDIR\GlassPlayer.exe"
  CreateShortcut "$DESKTOP\Glass Player.lnk" "$INSTDIR\GlassPlayer.exe"
  WriteRegStr HKCU "${UN}" "DisplayName" "Glass Player"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\GlassPlayer.exe"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  ; The updater runs this silently with /UPDATE and expects the app to come back.
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\GlassPlayer.exe"'
  ${EndIf}
SectionEnd
Section Uninstall
  !insertmacro CloseApp
  Delete "$INSTDIR\GlassPlayer.exe"
  Delete "$INSTDIR\GlassPlayer.exe.config"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  RMDir /r "$LOCALAPPDATA\GlassPlayer"
  Delete "$SMPROGRAMS\Glass Player.lnk"
  Delete "$DESKTOP\Glass Player.lnk"
  DeleteRegKey HKCU "${UN}"
SectionEnd
