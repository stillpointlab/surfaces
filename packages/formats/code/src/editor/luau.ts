import { LanguageDescription, LanguageSupport, StreamLanguage } from '@codemirror/language';

import type { StringStream } from '@codemirror/language';

// A lexical mode for Luau source, shared by editor, preview and diff. Keep the
// delimiter in the state so edits inside a long comment only retokenize its tail.
interface State {
  end: string;
  kind: 'comment' | 'string';
  depth: number;
}

function longToken(stream: StringStream, state: State) {
  const close = stream.string.indexOf(state.end, stream.pos);
  if (close < 0) stream.skipToEnd();
  else {
    stream.pos = close + state.end.length;
    state.end = '';
  }
  return state.kind;
}

const language = StreamLanguage.define<State>({
  name: 'luau',
  startState: () => ({ end: '', kind: 'string', depth: 0 }),
  token(stream, state) {
    if (state.end) return longToken(stream, state);
    if (stream.eatSpace()) return null;
    if (stream.match(/^(?:--)?\[=*\[/)) {
      const start = stream.current();
      state.end = start.replace(/^--/, '').replaceAll('[', ']');
      state.kind = start.startsWith('--') ? 'comment' : 'string';
      return longToken(stream, state);
    }
    if (stream.match('--')) {
      stream.skipToEnd();
      return 'comment';
    }
    const quote = stream.eat(/['"`]/);
    if (quote) {
      while (!stream.eol()) {
        const ch = stream.next();
        if (ch === quote) break;
        if (ch === '\\') stream.next();
      }
      return 'string';
    }
    if (
      stream.match(
        /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*(?:\.(?!\.)[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?[\d_]+)?)/
      )
    )
      return 'number';
    if (stream.match(/^[a-zA-Z_]\w*/)) {
      const word = stream.current();
      if (/^(function|repeat|do|then)$/.test(word)) state.depth++;
      if (/^(end|until|elseif)$/.test(word)) state.depth = Math.max(0, state.depth - 1);
      if (
        /^(and|break|continue|do|else|elseif|end|export|for|function|if|in|local|not|or|repeat|return|then|until|while)$/.test(
          word
        )
      )
        return 'keyword';
      if (word === 'type' && stream.match(/^\s+[a-zA-Z_]/, false)) return 'keyword';
      if (/^(true|false|nil)$/.test(word)) return 'atom';
      if (/^(number|string|boolean|any|unknown|never|thread|buffer|vector)$/.test(word))
        return 'typeName';
      if (stream.match(/^\s*\(/, false)) return 'variableName.function';
      return 'variableName';
    }
    if (stream.match(/^(?:\.\.=|\.\.\.?|::|->|\/\/?=?|[+*%^~<>=-]=?|[?&|])/)) return 'operator';
    if (stream.eat(/[({[]/)) state.depth++;
    else if (stream.eat(/[)}\]]/)) state.depth = Math.max(0, state.depth - 1);
    else stream.next();
    return null;
  },
  indent(state, after, context) {
    if (state.end) return null;
    const closes = /^(?:(?:end|else|elseif|until)\b|[)}\]])/.test(after);
    return Math.max(0, state.depth - Number(closes)) * context.unit;
  },
  languageData: {
    commentTokens: { line: '--', block: { open: '--[[', close: ']]' } },
    indentOnInput: /^\s*(?:end|else|elseif|until|[)}\]])$/,
  },
});

export const luau = LanguageDescription.of({
  name: 'Luau',
  extensions: ['luau'],
  support: new LanguageSupport(language),
});
