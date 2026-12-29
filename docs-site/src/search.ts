export interface SearchSection {
  heading: string;
  anchor: string;
  content: string;
}

export interface SearchDocument {
  title: string;
  description: string;
  url: string;
  sections: SearchSection[];
}

export interface SearchIndex {
  version: number;
  documents: SearchDocument[];
}

export interface SearchResult {
  document: SearchDocument;
  section?: SearchSection;
  score: number;
}

export function tokenizeSearchQuery(query: string): string[] {
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function highlightText(
  text: string,
  tokens: string[]
): Array<{ text: string; match: boolean }> {
  if (!tokens.length) return [{ text, match: false }];
  const escaped = tokens
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(${escaped.join("|")})`, "gi");
  return text
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: tokens.includes(part.toLowerCase()),
    }));
}

export function searchDocuments(
  documents: SearchDocument[],
  query: string,
  limit = 12
): SearchResult[] {
  const normalized = query.toLowerCase().trim();
  if (!normalized) {
    return documents.slice(0, limit).map((document) => ({
      document,
      score: 0,
    }));
  }
  const tokens = tokenizeSearchQuery(normalized);
  const results: SearchResult[] = [];

  for (const document of documents) {
    const title = document.title.toLowerCase();
    const description = document.description.toLowerCase();
    const titleHit = tokens.every((token) => title.includes(token));
    const descriptionHit = tokens.every((token) => description.includes(token));
    let bestSection: SearchSection | undefined;
    let sectionScore = 0;

    for (const section of document.sections) {
      const heading = section.heading.toLowerCase();
      const content = section.content.toLowerCase();
      if (!tokens.every((token) => heading.includes(token) || content.includes(token))) {
        continue;
      }
      const score =
        tokens.reduce((total, token) => {
          return (
            total +
            (heading.includes(token) ? 6 : 0) +
            (content.split(token).length - 1) * 0.5
          );
        }, 0) + 1;
      if (score > sectionScore) {
        sectionScore = score;
        bestSection = section;
      }
    }

    let score = 0;
    if (titleHit) score += 30;
    if (descriptionHit) score += 12;
    if (score || bestSection) {
      results.push({
        document,
        section: bestSection,
        score: score + sectionScore,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}
