import { zip } from '@/lib/zip';

/**
 * The outline a new AI use policy starts from: the nine headings of
 * `docs/simplified-ai-rmf-for-smes.md` (Appendix C), each with what to say
 * under it, as a Word file the organisation writes its own policy in.
 */
const TITLE = 'AI use policy';
const INTRODUCTION =
  'Replace the text under each heading with your own rules, and keep the whole policy to one or two pages. Then attach the finished file to the policy in Govern and choose it as the version to approve.';

export const AI_USE_POLICY_HEADINGS: ReadonlyArray<{
  heading: string;
  say: string;
}> = [
  {
    heading: 'Purpose and scope',
    say: 'Why there is a policy, and who and what it covers: all staff and contractors, and every AI tool, including AI features in software you already use.'
  },
  {
    heading: 'Approved tools, and asking for a new one',
    say: 'List the tools people may use and what for. Say who to ask for a new one, and that it is not used until they agree.'
  },
  {
    heading: 'Data rules',
    say: 'What must never be entered into a tool that is not approved for it, such as customer personal data, passwords or confidential financial information.'
  },
  {
    heading: 'Human responsibility',
    say: 'Whoever uses the output answers for it. It is checked before it is sent outside the organisation or used in a decision.'
  },
  {
    heading: 'Prohibited uses',
    say: 'Such as decisions about a person that nobody reviews, impersonating somebody, or making misleading content.'
  },
  {
    heading: 'Disclosure',
    say: 'When customers or colleagues must be told that AI was involved, and how.'
  },
  {
    heading: 'Intellectual property and confidentiality',
    say: "Who owns what a tool produces, and how to avoid using somebody else's work or giving away your own."
  },
  {
    heading: 'Reporting problems and incidents',
    say: 'What to report, such as a wrong or harmful output or data entered by mistake, who to, and how soon.'
  },
  {
    heading: 'Breaches of this policy, and its owner',
    say: 'What happens if somebody does not follow it, who owns the policy, and who to ask about it.'
  }
];

export const AI_USE_POLICY_OUTLINE_NAME = 'AI use policy - outline.docx';

const escaped = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A paragraph, its size in half points as Word counts them. */
const paragraph = (text: string, size = 22, bold = false) =>
  `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escaped(text)}</w:t></w:r></w:p>`;

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

export async function aiUsePolicyOutline(): Promise<Buffer> {
  const body = [
    paragraph(TITLE, 36, true),
    paragraph(INTRODUCTION),
    ...AI_USE_POLICY_HEADINGS.flatMap(({ heading, say }, i) => [
      paragraph(`${i + 1}. ${heading}`, 26, true),
      paragraph(say)
    ])
  ].join('');
  const parts = [
    {
      name: '[Content_Types].xml',
      data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
    },
    {
      name: '_rels/.rels',
      data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
    },
    {
      name: 'word/document.xml',
      data: `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`
    }
  ];
  const chunks: Uint8Array[] = [];
  for await (const chunk of zip(parts.map((p) => ({ ...p, compress: true }))))
    chunks.push(chunk);
  return Buffer.concat(chunks);
}
