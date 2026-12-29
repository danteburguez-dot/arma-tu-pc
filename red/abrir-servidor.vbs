' Abre Presupuesto Vinader desde el servidor de la red, en una ventana propia (sin navegador visible).
' Se conecta a la PC servidor por la red interna; no requiere internet.
Set sh = CreateObject("WScript.Shell")

' DIRECCION DEL SERVIDOR: cambiala por la IP del servidor si es distinta.
server = "192.168.1.57"
puerto = "3000"
url = "http://" & server & ":" & puerto & "/?app=1#/presupuesto"

' Busca Chrome o Edge para abrir en modo app (ventana dedicada).
edge = sh.ExpandEnvironmentStrings("%PROGRAMFILES(X86)%") & "\Microsoft\Edge\Application\msedge.exe"
edge64 = sh.ExpandEnvironmentStrings("%PROGRAMFILES%") & "\Microsoft\Edge\Application\msedge.exe"
chromeLocal = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Google\Chrome\Application\chrome.exe"
chrome64 = sh.ExpandEnvironmentStrings("%PROGRAMFILES%") & "\Google\Chrome\Application\chrome.exe"

Set fso = CreateObject("Scripting.FileSystemObject")
If fso.FileExists(chromeLocal) Then
  browser = chromeLocal
ElseIf fso.FileExists(chrome64) Then
  browser = chrome64
ElseIf fso.FileExists(edge64) Then
  browser = edge64
ElseIf fso.FileExists(edge) Then
  browser = edge
End If

If browser <> "" Then
  sh.Run """" & browser & """ --app=" & url, 1, False
Else
  sh.Run url, 1, False
End If
