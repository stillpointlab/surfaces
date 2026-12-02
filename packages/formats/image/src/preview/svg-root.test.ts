import { describe, expect, it } from 'vitest';

import { svgRootAttributes } from './svg-root';

const read = (text: string): Record<string, string> | null => {
  const attributes = svgRootAttributes(text);
  return attributes && Object.fromEntries(attributes);
};

describe('svgRootAttributes', () => {
  it('reads the root tag’s attributes', () => {
    expect(read('<svg width="320" height=\'180\' viewBox="0 0 320 180"></svg>')).toEqual({
      width: '320',
      height: '180',
      viewBox: '0 0 320 180',
    });
  });

  it('reads a root with no attributes, closed or not', () => {
    expect(read('<svg></svg>')).toEqual({});
    expect(read('<svg/>')).toEqual({});
    expect(read('<svg />')).toEqual({});
  });

  it('passes what may come before the root', () => {
    const text = [
      '﻿<?xml version="1.0" encoding="UTF-8"?>',
      '<!-- <svg width="1" height="1"> is not the root -->',
      '<?xml-stylesheet href="a.css"?>',
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">',
      '<svg',
      '  xmlns="http://www.w3.org/2000/svg"',
      '  width = "10mm"',
      '  height="5mm">',
      '</svg>',
    ].join('\n');

    expect(read(text)).toEqual({
      xmlns: 'http://www.w3.org/2000/svg',
      width: '10mm',
      height: '5mm',
    });
  });

  it('passes a doctype’s own declarations, whatever they hold', () => {
    const text = `<!DOCTYPE svg [
      <!-- a comment with a > and a ] in it -->
      <!ENTITY close "]>">
      <!ENTITY w "100">
    ]><svg width="&w;" height="40"/>`;

    // An entity the doctype declares is left as written.
    expect(read(text)).toEqual({ width: '&w;', height: '40' });
  });

  it('reads character references and XML’s own entities in a value', () => {
    expect(
      read('<svg width="&#49;&#x30;0" title="a &amp; b &lt;c&gt; &quot;d&quot; &apos;"/>')
    ).toEqual({
      width: '100',
      title: 'a & b <c> "d" \'',
    });
  });

  it('keeps a > inside a value', () => {
    expect(read('<svg data-note="a > b" width="7"/>')).toEqual({
      'data-note': 'a > b',
      width: '7',
    });
  });

  it('reads a root that carries a handler as text like any other', () => {
    expect(read('<svg onload="alert(1)" width="5" height="5"/>')).toEqual({
      onload: 'alert(1)',
      width: '5',
      height: '5',
    });
  });

  it.each([
    ['nothing', ''],
    ['text', 'not an image'],
    ['another root', '<html><svg width="1"/></html>'],
    ['a prefixed root', '<svg:svg xmlns:svg="http://www.w3.org/2000/svg" width="1"/>'],
    ['a longer name', '<svgs width="1"/>'],
    ['a tag that never closes', '<svg width="1"'],
    ['a value that never closes', '<svg width="1></svg>'],
    ['a value with no quotes', '<svg width=1></svg>'],
    ['a name with no value', '<svg hidden></svg>'],
    ['attributes run together', '<svg width="1"height="2"></svg>'],
    ['a comment that never closes', '<!-- <svg width="1"/>'],
    ['a doctype that never closes', '<!DOCTYPE svg [ <svg width="1"/>'],
  ])('answers null for %s', (_, text) => {
    expect(read(text)).toBeNull();
  });
});
