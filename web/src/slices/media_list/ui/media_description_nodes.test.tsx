import { expect, it } from 'vitest';
import { build_description_nodes } from './media_description_nodes';
import { EXTERNAL_LINK_REL, EXTERNAL_LINK_TARGET } from '../../../kernel/view/external_link_constants';

const LINK_URL = 'http://anilist.example/character/1';

const DESCRIPTION_CASES = [
  { kind: 'formatting and a stray closing break', description: '<i>One</i><br><b>two</b></br>three', markup: '<i>One</i><br><b>two</b><br>three' },
  { kind: 'HTML entities', description: 'Hunter&rsquo;s way&hellip;', markup: 'Hunter\u2019s way\u2026' },
  { kind: 'a script', description: 'safe<b><script>alert(1)</script></b> text', markup: 'safe<b></b> text' },
  { kind: 'event handlers', description: '<b onclick="alert(1)">bold</b><img src="x" onerror="alert(1)">', markup: '<b>bold</b>' },
  { kind: 'unknown elements', description: '<span style="color:red"><ruby>kept</ruby></span>', markup: 'kept' },
  { kind: 'a script link', description: '<a href="javascript:alert(1)">tap</a>', markup: 'tap' },
  {
    kind: 'a web link',
    description: `<a href="${LINK_URL}" id="author">site</a>`,
    markup: `<a href="${LINK_URL}" target="${EXTERNAL_LINK_TARGET}" rel="${EXTERNAL_LINK_REL}">site</a>`,
  },
] as const;

it.each(DESCRIPTION_CASES)('copies $kind safely', ({ description, markup }) => {
  const holder_element = document.createElement('div');
  holder_element.append(...build_description_nodes(description));
  expect(holder_element.innerHTML).toBe(markup);
});
