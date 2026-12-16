' Abre Presupuesto Vinader sin mostrar la ventana del servidor.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
sh.Run """" & folder & "\iniciar-servidor.bat""", 0, False
