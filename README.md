# Copy Text and Location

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

Each block uses exactly three backticks on its opening and closing lines, without a language label. The location block ends with one LF newline after its closing fence, including when copied alone. When selected text is included, its opening fence immediately follows on the next line, with no blank line between the blocks. Its closing fence also ends with one LF newline.

Both endpoints are always included. Paths use the operating system's native separators, and Windows drive letters are always uppercase (`C:\`). Coordinates use [VS Code's UTF-16 position model](https://code.visualstudio.com/api/references/vscode-api#Position): an emoji outside the basic multilingual plane takes two column units, and a tab takes one.

Selected text is copied directly from the editor, preserving whitespace, tabs, line endings, backticks, and unsaved edits. One LF newline is always added after the selected text, even if the selection already ends with a newline, before the closing fence. The coordinate note, location, and fence lines also use LF line endings. Backticks in the selection are not escaped, and the surrounding fences are not lengthened. Selections made backwards produce the same ordered range as forward selections. With multiple selections, the primary selection is copied. Its range describes the current editor contents, which may differ from the saved file.

Both commands use the primary selection and are shown for nonempty selections in local files and remote files (SSH, WSL, or containers). Remote paths use the extension host's operating system. Untitled and virtual documents are excluded because they do not have a usable file path; invoking either command directly explains the problem without changing the clipboard.

## Install into VS Code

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

## Try in a development window on Windows

`Run.cmd` opens a separate, isolated development window. It does not install the extension into your usual VS Code profile; use the installation steps above for that.

Install VS Code 1.85 or newer, then double-click **Run.cmd**. It builds a distributable extension folder, runs the unit tests, and opens an isolated Extension Development Host with this extension enabled. Select text in the specification that opens and use either right-click command. No separate Node.js installation or dependency download is needed.

Each launch writes its build output, test output, and VS Code logs under `MyLogOutput/yyyy-MM-dd_HH-mm-ss/`. The isolated profile and extension directory are also kept there. `MyLogOutput/` and `Build/` are ignored by Git. The extension does not log copied text.

```powershell
.\Run.ps1 -BuildOnly
.\Run.ps1 -Test
.\Run.ps1 -VisualStudioCodePath 'D:\Applications\VSCode\Code.exe'
```

`-Test` runs the tests inside the installed VS Code as well as the unit tests. It temporarily uses the system clipboard and restores its previous plain-text contents. Avoid copying other text during this test. Results are saved as `IntegrationResults.json` in the session folder.

## Development

The extension is plain JavaScript with no runtime or development dependencies. With Node.js 20 or newer, run `node Scripts/Build.js` to build and `node --test Tests/Extension.test.js` to run unit tests on any operating system. The build is placed in `Build/CopyTextLocation/`.

To run in a development window on macOS or Linux, launch `code --extensionDevelopmentPath="$PWD/Build/CopyTextLocation"` after building. To install into your usual VS Code profile, follow [Install into VS Code](#install-into-vs-code) above. The `files` list in `package.json` limits the package to `package.json`, `README.md`, `LICENSE`, and `Source/Extension.js`, so conversations, tests, scripts, session logs, and any other local folders are never included. The build copies the same files.

The tests cover exact clipboard output, triple-backtick fences, trailing newlines, both endpoints, native paths, uppercase drive letters, whitespace, Unicode, empty selections, unsupported documents, and clipboard failures. The VS Code integration checks exercise actual selections, clipboard writes, activation, unsaved edits, and selected Markdown containing code fences.
