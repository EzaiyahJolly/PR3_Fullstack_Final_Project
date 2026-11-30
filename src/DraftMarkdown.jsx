import Markdown from 'react-markdown';

export default function DraftMarkdown({ draft }) {
  const source = [
    draft.description_markdown.trim() && `## Description\n\n${draft.description_markdown}`,
    draft.example_markdown.trim() && `## Example\n\n${draft.example_markdown}`,
    draft.additional_markdown,
  ].filter(Boolean).join('\n\n');
  return <Markdown skipHtml>{source}</Markdown>;
}
