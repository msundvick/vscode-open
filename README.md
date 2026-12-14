# vscode-open

> Opens files using the OS's default program for the file type

## Install

Press <kbd>F1</kbd> and narrow down the list commands by typing `extension`. Pick `Extensions: Install Extension`.

Simply pick the `open` extension from the list.

## Usage

### Open Shortcut

The extension can also be executed on demand

- **Mac**: <kbd>Command</kbd> + <kbd>Alt</kbd> + <kbd>O</kbd>
- **Windows / Linux**: <kbd>Alt</kbd> + <kbd>O</kbd>

The default on Windows is not <kbd>Control</kbd> + <kbd>Alt</kbd>, because Windows treats that pair as <kbd>AltGr</kbd>. Many keyboard layouts type a character for <kbd>AltGr</kbd> + <kbd>O</kbd>, and then VS Code does not run the shortcut.

The command could also be found in the command palette (named `Open with default application`), or on the contextual menu in the file explorer.

When the Explorer or Open Editors list has focus, the shortcut opens the selected files. Otherwise, the shortcut and the command palette open the file in the active editor, including image previews. The explorer menu opens every selected file.

The shortcut reads the list selection through the built-in `copyFilePath` command, and then restores the previous clipboard text. If the clipboard held an image, the image is lost.

After each open, the status bar shows `Opened <file>` for a few seconds. The `Open with Default` output channel logs each attempt and any errors.

## Roadmap

- Add support for selecting browser (feel free to send PR)

Have fun! :beers:
