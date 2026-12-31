// Everything the page says, in one place so the words are easy to change. The
// banner and the confirmations are the local host brief's drafts (outcome 1),
// word for word; the pane's messages for a file it cannot open are the host-page
// spec's table. A confirmation is a question and, where the draft has one, the
// sentence after it: together they are the draft's words. The explorer's menu and
// dialogs are the file-operations spec's, where it has words for them. The git
// notice is the git-in-the-host spec's; the Changes view's messages are drafts.
// The commit's words in the check-in review, and the notice after a commit, are
// drafts; the review's choice ("On <branch>", "On a new branch") is its own. The apps' words
// (`apps`) are the apps-in-the-local-host spec's where it gives them (the "Show
// files…" question, the folder's reason, the menu's entries), and drafts beside
// them. Undo and redo (`journal`): the buttons' titles and the delete dialog's two
// questions are the undo-journal spec's; the rest are drafts.

export interface Confirmation {
  question: string;
  detail?: string;
  confirm: string;
  cancel: string;
}

/**
 * A name from outside (a file's, an app's) kept apart from the words around it
 * for direction, between U+2068 and U+2069: a name holding a right-to-left mark
 * then turns itself alone, not the rest of its line.
 */
export const isolated = (name: string): string => `\u2068${name}\u2069`;

/** A line ending's name in a sentence. */
const endingWord = (ending: string): string => (ending === 'mixed' ? 'mixed endings' : ending);

export const words = {
  explorer: 'Files',
  explorerTruncated: (shown: number) =>
    `Showing the first ${shown.toLocaleString('en')} files and folders.`,
  explorerFailed: (message: string) => `The folder could not be listed: ${message}`,
  /** The git-in-the-host spec's notice, for a folder that looks like a repository with no git. */
  gitNotFound: 'git was not found, so changes and commit are off.',

  nothingOpen: 'Select a file in the explorer.',
  loading: 'Opening…',
  preview: 'Preview',
  edit: 'Edit',
  changes: 'Changes',
  save: 'Save',
  unsaved: 'Unsaved edits',

  /** What the pane says when it cannot open a file, by the server's code. */
  cannotOpen: {
    notText: 'No format opens this file, and it is not text.',
    HOST_FILE_TOO_LARGE: 'This file is too large to open here.',
    HOST_FILE_NOT_FOUND: 'There is no file at this path.',
    HOST_PATH_OUTSIDE_ROOT: 'This path leads outside the served folder.',
    HOST_PATH_INVALID: 'This is not a path the host opens.',
  },
  /** A file a text format opens that turned out not to be text. */
  formatNotText: 'This file is not text, so it cannot open here.',
  /** Any other refusal: the server's own message says why. */
  cannotOpenOther: (message: string) => `This file could not be opened. ${message}`,
  loadFailed: 'The format for this file could not be loaded.',

  /** The Changes view, when the last commit's side cannot be shown. */
  diff: {
    notInHead: 'This file is not in the last commit, so there is nothing to compare it with.',
    HOST_NOT_TEXT: 'The last commit’s version of this file is not text, so it cannot be compared.',
    HOST_FILE_TOO_LARGE: 'The last commit’s version of this file is too large to compare here.',
    failed: (message: string) => `The last commit’s version could not be read. ${message}`,
    /** The whitespace control, and its three modes. */
    whitespace: 'Whitespace',
    whitespaceModes: { compare: 'Compared', ignore: 'Ignored', show: 'Shown' },
    /** Above the view, when the sides differ in ways it does not mark. */
    whitespaceOnly: 'This file differs from the last commit in whitespace alone.',
    endingsOnly: (file: string, head: string) =>
      `This file differs from the last commit in line endings alone: ${endingWord(file)} in the file, ${endingWord(head)} in the last commit. No line is marked for that, and git may still count every line as changed.`,
    endingsToo: (file: string, head: string) =>
      `Line endings differ: ${endingWord(file)} in the file, ${endingWord(head)} in the last commit. No line is marked for that alone.`,
  },

  /**
   * The token-for-the-run spec's words, in the page's one notice, which they keep:
   * a page left open while its server started again holds the old run's cookie.
   */
  restarted: 'This page’s server was started again. Open the address its terminal printed.',

  /** The open file went from disk while it had no unsaved edits. */
  deletedOnDisk: 'This file was deleted on disk.',

  banner: {
    changed: 'This file changed on disk after you opened it. Your edits are not saved.',
    deleted: 'This file was deleted on disk. Your edits are not saved.',
    reload: 'Reload',
  },
  saveFailed: (message: string) => `Your edits could not be saved. ${message}`,

  discard: (name: string): Confirmation => ({
    question: `Discard your unsaved edits to ${name}?`,
    confirm: 'Discard',
    cancel: 'Cancel',
  }),
  reload: {
    question: 'Reload from disk?',
    detail: 'Your unsaved edits will be lost.',
    confirm: 'Reload',
    cancel: 'Cancel',
  } satisfies Confirmation,
  saveOver: {
    question: 'Save over the newer file?',
    detail:
      'The file on disk changed after you opened it, and saving replaces those changes with yours.',
    confirm: 'Save anyway',
    cancel: 'Cancel',
  } satisfies Confirmation,
  /** Not in the brief: the spec asks Save to ask before it creates a deleted file again. */
  saveDeleted: {
    question: 'Create the file again?',
    detail: 'It was deleted on disk after you opened it, and saving creates it with your edits.',
    confirm: 'Create it',
    cancel: 'Cancel',
  } satisfies Confirmation,

  /**
   * The pane's words for an editor of a file's bytes (the pane-edits-bytes
   * spec's list, worded here): "Save a copy" and its dialog, a write's
   * refusals, and the notice for a copy undo cannot take back. Save, the
   * banner and their questions are the text editor's, above.
   */
  bytes: {
    saveCopy: 'Save a copy',
    copyTitle: 'Save a copy',
    copyConfirm: 'Save',
    /** A path whose ending is not the copy's. */
    copyEnding: (ending: string) =>
      ending === ''
        ? 'The copy’s name cannot end in an extension.'
        : `The copy is a ${ending} file, so its name must end in ${ending}.`,
    copyFailed: (message: string) => `The copy could not be saved. ${message}`,
    /** The file was closed while the dialog was open. */
    copyGone: 'The file is no longer open, so there is nothing to copy.',
    copyCannotUndo: 'The copy was saved, but it cannot be undone.',
    /** The same, where Undo had steps before it, which went with it. */
    copyCannotUndoEmptied:
      'The copy was saved, but it cannot be undone, and nothing done before it can be undone now.',
    tooLarge: 'This would be a file over 2 GiB, too large to save here.',
    noSpace: 'The disk is full, so this could not be saved.',
    locked: (label: string) =>
      `This file belongs to ${isolated(label)}, whose files are locked, so it cannot be saved. Show the app’s files to save it.`,
    /** A host that answers no validator, so a write cannot say which file it replaces. */
    noValidator: 'The host did not say which version of the file is on disk.',
  },

  /** The explorer's menu on a row (the file-operations spec's table). */
  menu: {
    label: (path: string) =>
      path === '' ? 'Options for the served folder' : `Options for ${path}`,
    newFile: 'New file…',
    rename: 'Rename…',
    delete: 'Delete…',
    /** Why a folder's writes are off: not in the spec, which leaves these to the page. */
    separate: 'A separate repository (a submodule or a nested one): change it there.',
    holdsSeparate: 'This folder holds a separate repository, which cannot be moved from here.',
    truncated: 'The folder is too large to list in full, so its files are not all known here.',
    /** The spec's draft: a folder above an app's locked files. */
    holdsLocked: 'This folder holds an app’s locked files. Show the files first.',
  },

  /**
   * The explorer's dialogs. The delete questions are the spec's words; the titles,
   * the buttons and the checks' messages are the page's own.
   */
  fileOps: {
    pathLabel: 'Path',
    cancel: 'Cancel',
    newFile: { title: 'New file', confirm: 'Create' },
    rename: { title: 'Rename', confirm: 'Rename' },
    deleteConfirm: 'Delete',
    deleteFile: (name: string) => `Delete ${name}?`,
    deleteFolder: (name: string, count: number) =>
      `Delete ${isolated(name)} and the ${count} ${count === 1 ? 'file' : 'files'} in it?`,
    deleteUnsaved: (name: string) => `${isolated(name)} has unsaved edits. Delete it anyway?`,
    /** A folder's delete when the open file, with unsaved edits, is inside it. */
    deleteUnsavedInside: (name: string) =>
      `${isolated(name)} has unsaved edits, which will be lost.`,
    /**
     * The undo-journal spec's: asked when the host cannot keep a delete to undo,
     * by its reason (the second is the spec's draft, the third a draft in its
     * shape). Delete sends it again, written with no step.
     */
    cannotUndo: {
      'too-large': 'This is too large to undo. Delete anyway?',
      'not-text':
        'An image or a large file is among these, and deleting it cannot be undone. Delete anyway?',
      link: 'A link is among these, and deleting it cannot be undone. Delete anyway?',
    },
    check: {
      empty: 'Enter a path.',
      noName: 'Enter a name after the last slash.',
      leadingSlash: 'Start the path inside the served folder, without a leading slash.',
      dotDot: 'A path cannot have a “..” segment.',
      dot: 'A path cannot have a “.” segment.',
      insideItself: 'A folder cannot move inside itself.',
      fileExists: (path: string) => `There is already a file at ${path}.`,
      folderExists: (path: string) => `There is already a folder at ${path}.`,
      fileInTheWay: (path: string) => `${isolated(path)} is a file, so it cannot hold another.`,
    },
  },

  /** An app's row, its menu, its pane, and the lock. */
  apps: {
    /** The menu on an app's row (the spec's entries). */
    open: 'Open',
    showFiles: 'Show files…',
    lockFiles: 'Lock files',
    menuLabel: (label: string) => `Options for ${label}`,
    /** The spec's draft, word for word: asked before an app's files are shown. */
    showFilesConfirm: {
      question: 'Show this app’s files?',
      detail:
        'Changes made to them skip the app’s rules, and the app may report problems until they are fixed.',
      confirm: 'Show files',
      cancel: 'Cancel',
    } satisfies Confirmation,
    /** The row above the tree for an app at the served folder's root. */
    rootRows: 'Apps in the served folder',
    unlocked: 'unlocked',
    unlockedTitle: 'Unlocked: this app’s files are listed, and changes to them skip its rules',
    holdsChanges: 'Holds changes',
    /** The notice after "Lock files": the problems the lifecycle reports follow it. */
    locked: (label: string) => `The files of ${isolated(label)} are locked again.`,
    lockedProblems: (label: string) =>
      `The files of ${isolated(label)} are locked again. The app reports problems with them:`,
    lockFailed: (message: string) => `The files could not be locked. ${message}`,
    unlockFailed: (message: string) => `The files could not be shown. ${message}`,
    /** The pane's line over a locked file, which opens in its preview. */
    lockedLine: (label: string) =>
      `This file belongs to ${isolated(label)}, whose files are locked, so it opens in its preview. Show the app’s files to edit it here.`,
    /** The app pane, when it has nothing to mount. */
    loading: 'Opening the app…',
    noApp: 'There is no app at this address.',
    notFound: 'The app has no page at this address.',
    /** The link beside it. */
    firstPage: (label: string) => `Open ${label}`,
    unknownApp: (app: string) => `This page cannot show the ${app} app.`,
    loadFailed: 'The app could not be loaded.',
    readFailed: (message: string) => `The app could not be read. ${message}`,
    /** An app's commit summary when its review gives none, named for the instance. */
    checkinTitle: (label: string) => `${label} check-in`,
    /** An instance discovery found but cannot open: its manifest, or an overlap. */
    invalidTitle: (label: string) => `${label} cannot open`,
    invalidIntro: 'These are the problems with its files:',
    invalidHelp: 'Show its files to fix them, then lock them again.',
    /** Creating an instance from a folder's menu: the app's own `meta.create` copy beside these. */
    create: {
      /** The menu's entry. `noun` carries its article: "an inventory". */
      entry: (noun: string) => `Create ${noun} here…`,
      title: (noun: string) => `Create ${noun}`,
      folder: 'Folder',
      folderExample: (example: string) => `For example ${example}.`,
      rootHelp: 'Leave it empty to create at the root of the served folder.',
      /** Under the folder, while it already holds files: they go behind the app's row. */
      holdsFiles: (count: number) =>
        `This folder already holds ${count === 1 ? '1 file' : `${count} files`}. The explorer will show the app in the folder’s place; “Show files…” on the app’s row shows ${count === 1 ? 'it' : 'them'} again.`,
      confirm: 'Create',
      cancel: 'Cancel',
      loadFailed: 'The form could not be loaded.',
      check: {
        leadingSlash: 'Start the folder inside the served folder, without a leading slash.',
        dotDot: 'A folder cannot have a “..” segment.',
        empty: 'A folder’s name cannot be empty between two slashes.',
        consent: 'Tick the box above to create at the root of the served folder.',
      },
    },
  },

  /** Undo and Redo: the explorer header's buttons, the keys, and what they say after. */
  journal: {
    /**
     * The buttons' titles and names: the spec's "Undo: Delete notes.md". Their
     * faces are `<spl-icon>`'s `undo` and `redo`, so the folder's name keeps its room.
     */
    undoTitle: (label: string) => `Undo: ${label}`,
    redoTitle: (label: string) => `Redo: ${label}`,
    nothingToUndo: 'Nothing to undo',
    nothingToRedo: 'Nothing to redo',
    /** Disabled once the server was started again, whatever step was last read. */
    offAfterRestart: (which: 'undo' | 'redo') =>
      `${which === 'undo' ? 'Undo' : 'Redo'} is off: this page’s server was started again`,
    /** The notice after one lands. */
    done: (which: 'undo' | 'redo', label: string) =>
      `${which === 'undo' ? 'Undone' : 'Redone'}: ${label}`,
    /** The notice after a refusal: a file changed since says which, in the host's words. */
    failed: (which: 'undo' | 'redo', code: string, message: string) =>
      code === 'HOST_UNDO_CONFLICT'
        ? message
        : `Could not ${which === 'undo' ? 'undo' : 'redo'}. ${message}`,
    /** An app's op the host wrote with no step. */
    opCannotUndo: (reason: 'too-large' | 'not-text' | 'link') =>
      reason === 'too-large'
        ? 'This change was too large to keep, so it cannot be undone.'
        : reason === 'link'
          ? 'This change removed a link, so it cannot be undone.'
          : 'This change touched a file that is not text, so it cannot be undone.',
  },

  /**
   * The Commit button, the commit's words in the check-in review (the explorer's
   * and every app's), and the notice after a commit. The review's own words
   * ("Files", "All", "On <branch>", "New branch name", …) are the component's.
   */
  commit: {
    button: 'Commit',
    /** The button's name for a screen reader, with the count it shows. */
    buttonLabel: (count: number) =>
      count === 0
        ? 'Commit: nothing has changed'
        : `Commit: ${count} changed ${count === 1 ? 'file' : 'files'}`,
    /** The button's title and name once the server was started again, whatever has changed. */
    offAfterRestart: 'Commit is off: this page’s server was started again',
    title: 'Commit',
    readFailed: (message: string) => `The changes could not be read. ${message}`,
    nothing: 'Nothing has changed since the last commit.',
    status: { changed: 'changed', new: 'new', moved: 'moved', deleted: 'deleted' },
    summary: 'Summary',
    details: 'Details (optional)',
    detached: 'HEAD is detached (not on a branch), so the commit goes on a new branch.',
    unsaved: (name: string) =>
      `Your unsaved edits to ${isolated(name)} are not in this commit. Save them first to include them.`,
    check: {
      noFiles: 'Choose at least one file to commit.',
      noSummary: 'Write a summary for the commit.',
    },
    confirm: 'Commit',
    committing: 'Committing…',
    cancel: 'Cancel',
    notice: (short: string, branch: string) => `Committed ${short} on ${branch}.`,
    dismiss: 'Dismiss',
  },

  /**
   * A file brought into the folder (dropped on the tree, pasted into it, or
   * picked): the menu's entry, the notice's line while it runs and its lines
   * after, and each refusal. Drafts.
   */
  bringIn: {
    /** On a folder's menu and the space under the rows: the browser's own file dialog. */
    entry: 'Add files…',
    cancel: 'Cancel',
    /** The notice while it runs: the file on its way, and how many wait behind it. */
    adding: (name: string, left: number) =>
      left === 0 ? `Adding ${isolated(name)}…` : `Adding ${isolated(name)}… ${left} more after it.`,
    /** The notice after, by count. */
    added: (count: number) =>
      count === 0 ? 'No file was added.' : `Added ${count === 1 ? '1 file' : `${count} files`}.`,
    stopped: (count: number) =>
      count === 0
        ? 'Stopped. No file was added.'
        : `Stopped. ${count === 1 ? '1 file was' : `${count} files were`} added before it.`,
    /**
     * Its lines: a name that was taken, and a file whose step could not be kept;
     * `emptied` where Undo had steps before it, which went with it.
     */
    renamed: (name: string, as: string) =>
      `${isolated(name)} was added as ${isolated(as)}: the name was taken.`,
    cannotUndo: (name: string, reason: 'too-large' | 'not-text' | 'link', emptied = false) =>
      (reason === 'too-large'
        ? `Adding ${isolated(name)} cannot be undone: it is too large to keep.`
        : `Adding ${isolated(name)} cannot be undone.`) +
      (emptied ? ' Nothing done before it can be undone now.' : ''),
    /** What was not added, each with why. */
    folder: (name: string) => `${isolated(name)} is a folder. Only files can be added.`,
    backslash: (name: string) =>
      `${isolated(name)} was not added: a name here cannot have a backslash.`,
    gitName: (name: string) => `${isolated(name)} was not added: that name is git’s own.`,
    dots: (name: string) => `${isolated(name)} was not added: a name cannot be dots alone.`,
    badName: (name: string, why: string) => `${isolated(name)} was not added. ${why}`,
    tooLarge: (name: string) => `${isolated(name)} was not added: it is over 2 GiB.`,
    noSpace: (name: string) => `${isolated(name)} was not added: the disk is full.`,
    locked: (name: string, label: string) =>
      `${isolated(name)} was not added: the files of ${isolated(label)} are locked.`,
    failed: (name: string, message: string) => `${isolated(name)} was not added. ${message}`,
    noFreeName: (name: string) =>
      `${isolated(name)} was not added: no free name was found beside it.`,
    /** A file that landed and that the tree does not show: git ignores it, or the walk passes it over. */
    notListed: (name: string, git: boolean) =>
      git
        ? `${isolated(name)} was added. Git ignores it, so the tree does not show it.`
        : `${isolated(name)} was added, but the tree does not show it.`,
    /** After Cancel, while the page looks whether the file on its way landed all the same. */
    stopping: (name: string) => `Stopping ${isolated(name)}…`,
    /** A file that had all been sent when Cancel was pressed, which the host added. */
    addedBeforeCancel: (name: string, as: string) =>
      as === name
        ? `${isolated(name)} was added: it had all been sent before Cancel took effect.`
        : `${isolated(name)} was added as ${isolated(as)}: it had all been sent before Cancel took effect, and the name was taken.`,
    /** After Cancel: the file on its way, and those that waited behind it. */
    stoppedOnItsWay: (name: string) =>
      `${isolated(name)} was stopped on its way, and nothing of it kept.`,
    notSent: (count: number) =>
      `${count} more ${count === 1 ? 'file was' : 'files were'} not sent.`,
  },
} as const;

/** The pane's message for a refusal it met opening a file, by code. */
export function cannotOpen(code: string, message: string): string {
  const known = words.cannotOpen as Record<string, string>;
  return Object.hasOwn(known, code) && code !== 'notText'
    ? known[code]
    : words.cannotOpenOther(message);
}
