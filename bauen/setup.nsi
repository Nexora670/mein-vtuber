Unicode true
!include "MUI2.nsh"
Name "Mein VTuber"
OutFile "Mein-VTuber-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Mein VTuber"
SetCompressor /SOLID lzma
SetCompressorDictSize 32
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Mein VTuber.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Mein VTuber"
VIAddVersionKey "FileDescription" "Mein VTuber Setup"
VIAddVersionKey "FileVersion" "1.0.0"
VIAddVersionKey "LegalCopyright" ""
!define UK "Software\Microsoft\Windows\CurrentVersion\Uninstall\MeinVTuber"
Section
  SetOutPath "$INSTDIR"
  File /r "win\*"
  WriteUninstaller "$INSTDIR\Deinstallieren.exe"
  CreateShortCut "$DESKTOP\Mein VTuber.lnk" "$INSTDIR\Mein VTuber.exe"
  CreateShortCut "$SMPROGRAMS\Mein VTuber.lnk" "$INSTDIR\Mein VTuber.exe"
  WriteRegStr HKCU "${UK}" "DisplayName" "Mein VTuber"
  WriteRegStr HKCU "${UK}" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "${UK}" "DisplayIcon" "$INSTDIR\Mein VTuber.exe"
  WriteRegStr HKCU "${UK}" "UninstallString" '"$INSTDIR\Deinstallieren.exe"'
SectionEnd
Section "Uninstall"
  Delete "$DESKTOP\Mein VTuber.lnk"
  Delete "$SMPROGRAMS\Mein VTuber.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UK}"
SectionEnd
