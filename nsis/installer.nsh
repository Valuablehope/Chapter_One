# Versions up to 4.1.0 keep product images and logos (and sometimes .env) inside
# the install folder, which the old version's uninstaller deletes during an
# update. This runs before that, whichever way the installer was started, and
# copies them to the user's data folder. Files already there are never replaced.
# "chapter-one-pos" is the "name" in package.json (see getEnvPath in main.ts).
!macro customInit
  SetShellVarContext current
  ${If} ${FileExists} "$INSTDIR\resources\backend\uploads\*.*"
    CreateDirectory "$APPDATA\chapter-one-pos\uploads"
    nsExec::Exec '"$SYSDIR\robocopy.exe" "$INSTDIR\resources\backend\uploads" "$APPDATA\chapter-one-pos\uploads" /E /XC /XN /XO /R:2 /W:1'
    Pop $R9
    # robocopy: 8 and above, or "error", means some files were not copied
    ${If} $R9 == "error"
    ${OrIf} $R9 >= 8
      MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Your product images could not be copied to a safe place, and this update would delete them.$\r$\n$\r$\nContinue without them?" /SD IDNO IDYES +2
      Quit
    ${EndIf}
  ${EndIf}
  ${IfNot} ${FileExists} "$APPDATA\chapter-one-pos\.env"
    CreateDirectory "$APPDATA\chapter-one-pos"
    ${If} ${FileExists} "$INSTDIR\.env"
      CopyFiles /SILENT "$INSTDIR\.env" "$APPDATA\chapter-one-pos\.env"
    ${ElseIf} ${FileExists} "$INSTDIR\resources\.env"
      CopyFiles /SILENT "$INSTDIR\resources\.env" "$APPDATA\chapter-one-pos\.env"
    ${EndIf}
  ${EndIf}
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
!macroend
