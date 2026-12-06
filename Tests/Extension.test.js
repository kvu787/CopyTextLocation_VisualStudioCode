const assert = require('node:assert/strict');
const fileSystem = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fileSystem.readFileSync(path.join(__dirname, '../Source/Extension.js'), 'utf8');
const note = 'Lines and columns are 1-based. Columns are StartInclusive:EndExclusive. Columns count UTF-16 code units.';
const textCommand = 'copyTextLocation.copyTextAndLocation';
const locationCommand = 'copyTextLocation.copyLocation';

// VS Code's Uri.fsPath reports Windows drive letters in lowercase, so the default path does too.
function createEditor(text = 'Hello', filePath = 'c:\\Project\\Example.cs') {
    const selection = {
        start: { line: 11, character: 4 },
        end: { line: 11, character: 9 },
        isEmpty: false
    };
    return {
        selection,
        document: {
            isUntitled: false,
            uri: { scheme: 'file', fsPath: filePath, path: '/deliberately/different' },
            getText(range) {
                assert.equal(range, selection, 'Read exactly the primary selection');
                return text;
            }
        }
    };
}

function activate(editor = createEditor(), writeText) {
    const state = { clipboard: 'Existing clipboard', warnings: [], errors: [], subscriptions: [], commands: new Map() };
    const vscode = {
        window: {
            activeTextEditor: editor,
            showWarningMessage: message => state.warnings.push(message),
            showErrorMessage: message => state.errors.push(message)
        },
        env: { clipboard: { writeText: writeText || (async text => { state.clipboard = text; }) } },
        commands: {
            registerCommand(command, callback) {
                assert.ok(!state.commands.has(command), 'Each command is registered once');
                state.commands.set(command, callback);
                return { dispose() { state.commands.delete(command); } };
            }
        }
    };
    const context = {
        module: { exports: {} },
        Error,
        require(name) {
            assert.equal(name, 'vscode');
            return vscode;
        }
    };
    vm.runInNewContext(source, context, { filename: 'Extension.js' });
    context.module.exports.activate(state);
    state.window = vscode.window;
    state.execute = (command = textCommand) => state.commands.get(command)();
    return state;
}

test('registers both contributed commands and disposes them with the extension', () => {
    const state = activate();
    const manifest = require('../package.json');
    const expectedCommands = [textCommand, locationCommand];
    assert.deepEqual([...state.commands.keys()], expectedCommands);
    assert.deepEqual(manifest.contributes.commands.map(command => command.command), expectedCommands);
    assert.deepEqual(manifest.contributes.commands.map(command => command.title), ['Copy text and location', 'Copy location']);
    assert.deepEqual(manifest.contributes.menus['editor/context'].map(item => item.command), expectedCommands);
    for (const command of manifest.contributes.commands) {
        assert.equal(command.enablement, 'editorHasSelection && (resourceScheme == file || resourceScheme == vscode-remote)');
    }
    assert.deepEqual(
        manifest.contributes.menus['editor/context'].map(item => item.group),
        ['9_cutcopypaste@2.1', '9_cutcopypaste@2.2']
    );
    for (const item of manifest.contributes.menus['editor/context']) {
        assert.equal(item.when, 'editorHasSelection && (resourceScheme == file || resourceScheme == vscode-remote)');
    }
    assert.equal(state.subscriptions.length, 2);
    for (const subscription of state.subscriptions) { subscription.dispose(); }
    assert.equal(state.commands.size, 0);
});

test('packages only the extension entry point, license, manifest, and README', () => {
    const manifest = require('../package.json');
    // vsce always adds package.json and README.md, and refuses to combine "files" with .vscodeignore.
    assert.deepEqual(manifest.files, ['Source/Extension.js', 'LICENSE']);
    assert.equal(path.resolve(__dirname, '..', manifest.main), path.resolve(__dirname, '..', manifest.files[0]));
    assert.equal(fileSystem.existsSync(path.join(__dirname, '../.vscodeignore')), false);
});

test('copies the complete single-line payload, including triple-backtick fences, both endpoints, and trailing newlines', async () => {
    const state = activate();
    await state.execute();
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-12:10\n${note}\n\`\`\`\n\`\`\`\nHello\n\`\`\`\n`);
});

test('Copy location copies only the triple-backtick location block followed by one LF newline without reading selected text', async () => {
    const editor = createEditor();
    editor.document.getText = () => { assert.fail('Copy location must not read the selected text'); };
    const state = activate(editor);
    await state.execute(locationCommand);
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-12:10\n${note}\n\`\`\`\n`);
});

for (const filePath of [
    '/home/user/Project/Example.cs',
    '/Users/user/Project/Example.cs',
    'C:\\Project with spaces\\日本語 #%.txt',
    '\\\\server\\share\\Example.cs',
    '/home/user/literal\\backslash.txt'
]) {
    test(`uses the filesystem path unchanged: ${filePath}`, async () => {
        const state = activate(createEditor('Hello', filePath));
        await state.execute();
        assert.equal(state.clipboard, `\`\`\`\n${filePath}:12:5-12:10\n${note}\n\`\`\`\n\`\`\`\nHello\n\`\`\`\n`);
        await state.execute(locationCommand);
        assert.equal(state.clipboard, `\`\`\`\n${filePath}:12:5-12:10\n${note}\n\`\`\`\n`);
    });
}

test('uppercases a lowercase Windows drive letter and leaves the rest of the path unchanged', async () => {
    const state = activate(createEditor('Hello', 'd:\\work\\example.cs'));
    await state.execute();
    assert.equal(state.clipboard, `\`\`\`\nD:\\work\\example.cs:12:5-12:10\n${note}\n\`\`\`\n\`\`\`\nHello\n\`\`\`\n`);
    await state.execute(locationCommand);
    assert.equal(state.clipboard, `\`\`\`\nD:\\work\\example.cs:12:5-12:10\n${note}\n\`\`\`\n`);
});

for (const selectedText of ['  \tHello  ', 'first\nsecond\n', 'first\r\nsecond\r\n', '\t😀e\u0301', '```\n<>&\\\n```', '\n', '````\n```\n````']) {
    test(`preserves the selection verbatim inside the text block: ${JSON.stringify(selectedText)}`, async () => {
        const state = activate(createEditor(selectedText));
        await state.execute();
        assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-12:10\n${note}\n\`\`\`\n\`\`\`\n${selectedText}\n\`\`\`\n`);
    });
}

test('uses ordered multiline endpoints even for a reversed selection', async () => {
    const editor = createEditor('first\nsecond');
    editor.selection.end = { line: 14, character: 8 };
    editor.selection.anchor = editor.selection.end;
    editor.selection.active = editor.selection.start;
    const state = activate(editor);
    await state.execute();
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-15:9\n${note}\n\`\`\`\n\`\`\`\nfirst\nsecond\n\`\`\`\n`);
    await state.execute(locationCommand);
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-15:9\n${note}\n\`\`\`\n`);
});

test('keeps an exclusive endpoint at the beginning of the following line', async () => {
    const editor = createEditor('Hello\r\n');
    editor.selection.end = { line: 12, character: 0 };
    const state = activate(editor);
    await state.execute();
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-13:1\n${note}\n\`\`\`\n\`\`\`\nHello\r\n\n\`\`\`\n`);
    await state.execute(locationCommand);
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-13:1\n${note}\n\`\`\`\n`);
});

test('copies the primary selection when multiple selections exist', async () => {
    const editor = createEditor();
    editor.selections = [editor.selection, { start: { line: 20, character: 0 } }];
    const state = activate(editor);
    await state.execute();
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-12:10\n${note}\n\`\`\`\n\`\`\`\nHello\n\`\`\`\n`);
    await state.execute(locationCommand);
    assert.equal(state.clipboard, `\`\`\`\nC:\\Project\\Example.cs:12:5-12:10\n${note}\n\`\`\`\n`);
});

test('copies remote files using their filesystem paths', async () => {
    const editor = createEditor('Hello', '/work/Example.cs');
    editor.document.uri.scheme = 'vscode-remote';
    const state = activate(editor);
    await state.execute();
    assert.equal(state.clipboard, `\`\`\`\n/work/Example.cs:12:5-12:10\n${note}\n\`\`\`\n\`\`\`\nHello\n\`\`\`\n`);
    await state.execute(locationCommand);
    assert.equal(state.clipboard, `\`\`\`\n/work/Example.cs:12:5-12:10\n${note}\n\`\`\`\n`);
});

for (const scenario of ['no editor', 'empty selection', 'untitled document', 'virtual document']) {
    test(`${scenario} leaves the clipboard unchanged and explains why`, async () => {
        const editor = createEditor();
        if (scenario === 'empty selection') { editor.selection.isEmpty = true; }
        if (scenario === 'untitled document') { editor.document.isUntitled = true; }
        if (scenario === 'virtual document') { editor.document.uri.scheme = 'git'; }
        const state = activate(editor);
        if (scenario === 'no editor') { state.window.activeTextEditor = undefined; }
        await state.execute(textCommand);
        await state.execute(locationCommand);
        assert.equal(state.clipboard, 'Existing clipboard');
        assert.equal(state.warnings.length, 2);
        assert.equal(state.errors.length, 0);
    });
}

for (const [command, description] of [[textCommand, 'text and location'], [locationCommand, 'location']]) {
    test(`${command} awaits clipboard completion and reports clipboard failures`, async () => {
        let rejectWrite;
        const state = activate(createEditor(), () => new Promise((resolve, reject) => { rejectWrite = reject; }));
        let completed = false;
        const result = state.execute(command).then(() => { completed = true; });
        await Promise.resolve();
        assert.equal(completed, false);
        rejectWrite(new Error('Clipboard unavailable'));
        await result;
        assert.deepEqual(state.errors, [`Could not copy ${description}: Clipboard unavailable`]);
        assert.equal(state.clipboard, 'Existing clipboard');
    });
}
