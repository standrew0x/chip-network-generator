Option Explicit
Dim shell, files, folder, request, ready, i
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
folder = files.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = folder
Function IsReady()
  On Error Resume Next
  Dim req
  Set req = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  req.setTimeouts 500, 500, 500, 500
  req.open "GET", "http://localhost:8781/", False
  req.send
  IsReady = (Err.Number = 0 And req.status = 200)
  Err.Clear
End Function
If Not IsReady() Then shell.Run "node """ & folder & "\tools\server.mjs""", 0, False
ready = False
For i = 1 To 30
  If IsReady() Then
    ready = True
    Exit For
  End If
  WScript.Sleep 200
Next
If ready Then
  shell.Run "http://localhost:8781/", 1, False
Else
  MsgBox "The generator could not start. Install Node.js, then run npm run dev in this folder.", 48, "Chip Network Generator"
End If
