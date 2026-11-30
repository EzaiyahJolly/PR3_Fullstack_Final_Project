import Markdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export default function DraftMarkdown({ draft }) {
  const source = draft.target_slug ? draft.additional_markdown : [
    draft.description_markdown.trim() && `## Description\n\n${draft.description_markdown}`,
    draft.example_markdown.trim() && `## Example\n\n${draft.example_markdown}`,
    draft.additional_markdown,
  ].filter(Boolean).join('\n\n');
  return <Markdown skipHtml remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{source}</Markdown>;
}
