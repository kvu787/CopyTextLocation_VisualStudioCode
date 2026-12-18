# Copy Text and Location

## Description

This is an extension for Visual Studio Code that provides commands for "Copy text and location" and "Copy location".

Select text in a file, right-click the selection, and choose **Copy text and location** or **Copy location**. Both commands are also available in the Command Palette.

**Copy text and location** puts two Markdown code blocks on the clipboard. The first contains the absolute file path and range followed by the coordinate note. The second contains the exact selected text:

````text
```
C:\Project\Example.cs:12:5-12:10
Lines and columns are 1-based. Columns are StartInclusive:EndExclusive. Columns count UTF-16 code units.
```
```
Hello
```
````

**Copy location** includes only the first block:

````text
```
C:\Project\Example.cs:12:5-12:10
Lines and columns are 1-based. Columns are StartInclusive:EndExclusive. Columns count UTF-16 code units.
```
````

## Build and install

- Create the `.vsix` file with this:

```cmd
REM copy/paste batch commands for my machine
cd "C:\Users\K\Repository\CopyTextLocation_VisualStudioCode"
set "PATH=C:\Users\K\Program\node-v26.15.1-win-x64;%PATH%"
npx "--yes" "@vscode/vsce" "package" "--no-dependencies"
```

- Open vscode
- Uninstall existing "Copy Text and Location" extension
- Close and reopen vscode
- Ctrl+Shift+P > Extensions: Install from VSIX...
- Select the `.vsix` file you created
