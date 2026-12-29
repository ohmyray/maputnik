import React from "react";
import type { BatfishLocation } from "../types";
import DocsLayout, { type DocHeading } from "./docs-layout";

interface MarkdownFrontMatter {
  title?: string;
  description?: string;
  headings?: DocHeading[];
}

interface MarkdownWrapperProps {
  location?: BatfishLocation;
  frontMatter?: MarkdownFrontMatter;
  children?: React.ReactNode;
}

export default function MarkdownWrapper(props: MarkdownWrapperProps) {
  const frontMatter = props.frontMatter || {};
  const headings = frontMatter.headings || [];
  const firstHeading = headings.find((heading) => heading.level === 1);

  return (
    <DocsLayout
      location={props.location}
      title={frontMatter.title || (firstHeading && firstHeading.text)}
      description={frontMatter.description}
      headings={headings}
    >
      {props.children}
    </DocsLayout>
  );
}
