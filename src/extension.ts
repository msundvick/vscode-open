import * as vscode from "vscode";
import { spawn } from "child_process";
import * as path from "path";

const COMMAND = "vscode-open.openFileWithDefaultApplication";
const STATUS_TIMEOUT_MS = 2500;

/**
 * Activates the extension and registers the open command.
 */
export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel("Open with Default", {
    log: true,
  });
  context.subscriptions.push(
    log,
    vscode.commands.registerCommand(
      COMMAND,
      async (arg?: unknown, selected?: vscode.Uri[]) => {
        const targets = await resolveTargets(log, arg, selected);
        await openResources(log, targets);
      }
    )
  );
}

/**
 * Arguments that the list keybinding in package.json passes.
 */
interface KeybindingArgs {
  source?: "list";
}

/**
 * Decides which resources to open from the command arguments.
 *
 * - The Explorer context menu passes the clicked item and the full selection.
 * - The list keybinding passes `{ source: "list" }`. The selection of a
 *   focused list is not available to extensions, so this case reads it
 *   through the built-in `copyFilePath` command.
 * - Other keybindings and the command palette pass no arguments, so the
 *   command uses the active editor.
 */
async function resolveTargets(
  log: vscode.LogOutputChannel,
  arg: unknown,
  selected: vscode.Uri[] | undefined
): Promise<(vscode.Uri | undefined)[]> {
  if (selected?.length) {
    return selected;
  }
  if (arg instanceof vscode.Uri) {
    return [arg];
  }
  if ((arg as KeybindingArgs | undefined)?.source === "list") {
    const fromList = await focusedListSelection(log);
    if (fromList.length) {
      return fromList;
    }
  }
  return [activeUri()];
}

/**
 * Returns the files selected in the focused Explorer or Open Editors list.
 *
 * `copyFilePath` writes one path for each selected item to the clipboard.
 * This function clears the clipboard first, so an empty result means that
 * `copyFilePath` copied nothing. It restores the previous clipboard text
 * afterwards. The clipboard API only handles text, so an image on the
 * clipboard is lost.
 */
async function focusedListSelection(
  log: vscode.LogOutputChannel
): Promise<vscode.Uri[]> {
  const saved = await vscode.env.clipboard.readText();
  try {
    await vscode.env.clipboard.writeText("");
    await vscode.commands.executeCommand("copyFilePath");
    const text = await vscode.env.clipboard.readText();
    return text
      .split(/\r?\n/)
      .filter((line) => line.length > 0)
      .map((line) => vscode.Uri.file(line));
  } catch (error) {
    log.error("copyFilePath failed", error);
    return [];
  } finally {
    await vscode.env.clipboard.writeText(saved);
  }
}

/**
 * Opens each target file with the default application of the OS.
 */
async function openResources(
  log: vscode.LogOutputChannel,
  targets: (vscode.Uri | undefined)[]
): Promise<void> {
  const files = targets.filter(
    (t): t is vscode.Uri => t !== undefined && t.scheme === "file"
  );

  if (files.length === 0) {
    const first = targets.find((t) => t !== undefined);
    log.warn("No file to open", first?.toString() ?? "(no active editor)");
    vscode.window.setStatusBarMessage(
      first
        ? `$(warning) Cannot open ${first.scheme}: resources`
        : "$(warning) No file to open",
      STATUS_TIMEOUT_MS
    );
    return;
  }

  for (const file of files) {
    try {
      await launch(file.fsPath, log);
      log.info("Opened", file.fsPath);
    } catch (error) {
      log.error("Failed to open", file.fsPath, error);
      vscode.window.showWarningMessage(
        `Couldn't open ${path.basename(file.fsPath)}: ${String(error)}`
      );
      return;
    }
  }

  const label =
    files.length === 1
      ? path.basename(files[0].fsPath)
      : `${files.length} files`;
  vscode.window.setStatusBarMessage(
    `$(link-external) Opened ${label}`,
    STATUS_TIMEOUT_MS
  );
}

/**
 * Returns the URI of the file in the active editor, or undefined.
 *
 * Text editors report through `activeTextEditor`. Image previews, other
 * custom editors and notebooks only appear as tabs.
 */
function activeUri(): vscode.Uri | undefined {
  const editorUri = vscode.window.activeTextEditor?.document.uri;
  if (editorUri?.scheme === "file") {
    return editorUri;
  }

  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  if (
    input instanceof vscode.TabInputText ||
    input instanceof vscode.TabInputCustom ||
    input instanceof vscode.TabInputNotebook
  ) {
    return input.uri;
  }
  if (
    input instanceof vscode.TabInputTextDiff ||
    input instanceof vscode.TabInputNotebookDiff
  ) {
    return input.modified;
  }
  return editorUri;
}

/**
 * Starts the default application for `fsPath` without a shell.
 *
 * Resolves when the launcher process starts. On Windows, `explorer.exe`
 * always exits with code 1, so the exit code says nothing about success.
 * On other platforms, a non-zero exit code is logged.
 */
function launch(fsPath: string, log: vscode.LogOutputChannel): Promise<void> {
  const isWindows = process.platform === "win32";
  const command = isWindows
    ? "explorer.exe"
    : process.platform === "darwin"
    ? "open"
    : "xdg-open";
  // Windows file names cannot contain '"', so plain quoting is safe. Quoting
  // also stops explorer.exe from reading a ',' in the path as a separator.
  const args = isWindows ? [`"${fsPath}"`] : [fsPath];

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
      windowsVerbatimArguments: isWindows,
    });
    child.once("error", reject);
    child.once("spawn", () => {
      if (!isWindows) {
        child.once("exit", (code) => {
          if (code !== 0) {
            log.warn(`${command} exited with code ${code} for`, fsPath);
          }
        });
      }
      child.unref();
      resolve();
    });
  });
}
