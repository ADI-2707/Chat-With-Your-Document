'use client';

import type { CitationDto, UnverifiedSentence } from '@lens/shared';
import { Children, cloneElement, isValidElement, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { CitationChip } from './CitationChip';

const sanitizeSchema = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter(
    (tag) => tag !== 'img' && tag !== 'iframe' && tag !== 'script' && tag !== 'style',
  ),
};

function renderTokenizedText(
  text: string,
  citationsByMarker: Map<number, CitationDto>,
  unverifiedNumbers: Set<string>,
  selectedMarker: number | null,
  onSelectCitation?: (marker: number) => void,
): ReactNode {
  const segments = text.split(/(\[S\d+\])/g);
  return segments.map((segment, index) => {
    const match = /^\[S(\d+)\]$/.exec(segment);
    if (match) {
      const marker = Number(match[1]);
      return (
        <CitationChip
          key={`cit-${index}-${marker}`}
          marker={marker}
          citation={citationsByMarker.get(marker)}
          selected={selectedMarker === marker}
          onSelect={onSelectCitation}
        />
      );
    }

    if (unverifiedNumbers.size === 0) {
      return segment;
    }

    const numParts = segment.split(/(\d[\d,.:/%-]*)/g);
    return numParts.map((part, pIdx) => {
      if (unverifiedNumbers.has(part)) {
        return (
          <span
            key={`num-${index}-${pIdx}`}
            title="This number wasn't found in the cited source"
            className="border-b-2 border-dotted border-[--color-warning] bg-[--color-warning-soft]/50 px-0.5"
          >
            {part}
          </span>
        );
      }
      return part;
    });
  });
}

function transformChildren(
  children: ReactNode,
  citationsByMarker: Map<number, CitationDto>,
  unverifiedNumbers: Set<string>,
  selectedMarker: number | null,
  onSelectCitation?: (marker: number) => void,
): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === 'string') {
      return renderTokenizedText(
        child,
        citationsByMarker,
        unverifiedNumbers,
        selectedMarker,
        onSelectCitation,
      );
    }
    if (isValidElement<{ children?: ReactNode }>(child) && child.props.children) {
      return cloneElement(child, {
        children: transformChildren(
          child.props.children,
          citationsByMarker,
          unverifiedNumbers,
          selectedMarker,
          onSelectCitation,
        ),
      });
    }
    return child;
  });
}

export function MarkdownSafe({
  content,
  citations = [],
  unverifiedSentences = [],
  selectedMarker = null,
  onSelectCitation,
}: {
  content: string;
  citations?: CitationDto[];
  unverifiedSentences?: UnverifiedSentence[];
  selectedMarker?: number | null;
  onSelectCitation?: (marker: number) => void;
}) {
  const citationsByMarker = new Map<number, CitationDto>();
  for (const cit of citations) {
    citationsByMarker.set(cit.marker, cit);
  }

  const unverifiedNumbers = new Set<string>();
  for (const item of unverifiedSentences) {
    for (const num of item.unverifiedNumbers) {
      unverifiedNumbers.add(num);
    }
  }

  const decorate = (nodeChildren: ReactNode) =>
    transformChildren(
      nodeChildren,
      citationsByMarker,
      unverifiedNumbers,
      selectedMarker,
      onSelectCitation,
    );

  return (
    <div className="prose-sm max-w-[72ch] space-y-2 text-[length:var(--text-body)] leading-[1.6] text-[--color-text]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, sanitizeSchema]]}
        skipHtml
        disallowedElements={['img', 'iframe', 'script', 'style']}
        components={{
          a: ({ children }) => <span>{decorate(children)}</span>,
          p: ({ children }) => <p>{decorate(children)}</p>,
          li: ({ children }) => <li className="ml-5 list-disc">{decorate(children)}</li>,
          td: ({ children }) => (
            <td className="border border-[--color-border] px-2.5 py-1.5 text-[length:var(--text-small)]">
              {decorate(children)}
            </td>
          ),
          th: ({ children }) => (
            <th className="border border-[--color-border] bg-[--color-surface-muted] px-2.5 py-1.5 text-left text-[length:var(--text-small)] font-medium">
              {decorate(children)}
            </th>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full border-collapse border border-[--color-border]">
                {children}
              </table>
            </div>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
