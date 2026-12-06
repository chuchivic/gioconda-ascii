' Lanza un .cmd oculto y desacoplado de la terminal que lo invoca.
'   cscript //nologo launch_gen.vbs [run_pose.cmd|run_gen.cmd] [args...]
Dim base, name, extra, i, j
base = "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\"
name = "run_gen.cmd"
i = 0
If WScript.Arguments.Count > 0 Then
  name = WScript.Arguments(0)
  i = 1
End If
extra = ""
For j = i To WScript.Arguments.Count - 1
  extra = extra & " " & WScript.Arguments(j)
Next
Set sh = CreateObject("WScript.Shell")
sh.Run "cmd /c """ & base & name & extra & """", 0, False
