' WFoods ComandaFácil — Printer Bridge Launcher
' Executa o bridge em segundo plano (sem janela de comando)

Dim oShell, oFso, strPath, strLog
Set oShell  = WScript.CreateObject("WScript.Shell")
Set oFso    = WScript.CreateObject("Scripting.FileSystemObject")

strPath = oFso.GetParentFolderName(WScript.ScriptFullName)

If Not oFso.FolderExists(strPath & "\logs") Then
    oFso.CreateFolder(strPath & "\logs")
End If

strLog = strPath & "\logs\bridge.log"
oShell.CurrentDirectory = strPath

' Escreve timestamp no log
Dim oLog
Set oLog = oFso.OpenTextFile(strLog, 8, True)
oLog.WriteLine "[" & Now & "] Bridge iniciado pelo Windows"
oLog.Close

' Inicia o Node.js sem janela (0 = janela oculta)
oShell.Run "cmd /c node """ & strPath & "\bridge.js"" >> """ & strLog & """ 2>&1", 0, False

WScript.Quit
