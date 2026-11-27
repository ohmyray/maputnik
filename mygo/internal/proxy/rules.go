// Package proxy holds the forwarding rules of the desktop app.
//
// A rule matches a request URL and rewrites it to another origin, optionally
// injecting headers and query parameters. Rules are ordered: the first match
// wins.
package proxy

import (
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strings"
)

var (
	// ErrInvalidRule is returned when a rule cannot be used.
	ErrInvalidRule = errors.New("invalid rule")
)

// Match types.
const (
	MatchPrefix = "prefix"
	MatchHost   = "host"
	MatchGlob   = "glob"
	MatchRegex  = "regex"
)

// Rule forwards requests that match it.
type Rule struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Enabled bool   `json:"enabled"`
	// Scope limits the rule to a resource kind: all, style, tiles, sprites,
	// glyphs. It is applied by the page, which knows the kind of each request.
	Scope  string `json:"scope"`
	Match  Match  `json:"match"`
	Target Target `json:"target"`
	// Headers are set on the forwarded request, which is how a token stays out
	// of the page.
	Headers HeaderOps `json:"headers"`
	Query   QueryOps  `json:"query"`
	// TimeoutMS caps one forwarded request; 0 means the default.
	TimeoutMS int `json:"timeoutMs"`
}

// Match selects requests by URL.
type Match struct {
	Type  string `json:"type"`
	Value string `json:"value"`
}

// Target is where a matched request goes.
type Target struct {
	Kind    string `json:"kind"`
	BaseURL string `json:"baseURL"`
	// StripPrefix drops the matched prefix from the path.
	StripPrefix bool `json:"stripPrefix"`
	// ReplacePrefix replaces the matched prefix; it wins over StripPrefix.
	ReplacePrefix string `json:"replacePrefix"`
}

// HeaderOps edits the headers of the forwarded request.
type HeaderOps struct {
	Set    map[string]string `json:"set"`
	Remove []string          `json:"remove"`
}

// QueryOps edits the query of the forwarded request.
type QueryOps struct {
	Set    map[string]string `json:"set"`
	Remove []string          `json:"remove"`
}

// Validate reports why a rule cannot be used, or nil.
func (r Rule) Validate() error {
	if strings.TrimSpace(r.ID) == "" {
		return fmt.Errorf("%w: id is required", ErrInvalidRule)
	}
	if strings.TrimSpace(r.Name) == "" {
		return fmt.Errorf("%w: name is required", ErrInvalidRule)
	}
	switch r.Match.Type {
	case MatchPrefix, MatchHost, MatchGlob, MatchRegex:
	case "":
		return fmt.Errorf("%w: match type is required", ErrInvalidRule)
	default:
		return fmt.Errorf("%w: unknown match type %q", ErrInvalidRule, r.Match.Type)
	}
	if r.Match.Value == "" {
		return fmt.Errorf("%w: match value is required", ErrInvalidRule)
	}
	if r.Match.Type == MatchRegex {
		if _, err := regexp.Compile(r.Match.Value); err != nil {
			return fmt.Errorf("%w: match pattern: %v", ErrInvalidRule, err)
		}
	}
	if r.Target.Kind != "" && r.Target.Kind != "remote" {
		return fmt.Errorf("%w: unsupported target kind %q", ErrInvalidRule, r.Target.Kind)
	}
	base, err := url.Parse(r.Target.BaseURL)
	if err != nil || (base.Scheme != "http" && base.Scheme != "https") || base.Host == "" {
		return fmt.Errorf("%w: target base URL must be an absolute http(s) URL", ErrInvalidRule)
	}
	return nil
}

// Matches reports whether the rule applies to rawURL.
func (r Rule) Matches(rawURL string) bool {
	if !r.Enabled {
		return false
	}
	switch r.Match.Type {
	case MatchPrefix:
		return strings.HasPrefix(rawURL, r.Match.Value)
	case MatchHost:
		parsed, err := url.Parse(rawURL)
		if err != nil {
			return false
		}
		return strings.EqualFold(parsed.Host, r.Match.Value)
	case MatchGlob:
		pattern, err := globToRegexp(r.Match.Value)
		if err != nil {
			return false
		}
		return pattern.MatchString(rawURL)
	case MatchRegex:
		pattern, err := regexp.Compile(r.Match.Value)
		if err != nil {
			return false
		}
		return pattern.MatchString(rawURL)
	}
	return false
}

// Rewrite returns the URL the matched request is forwarded to.
func (r Rule) Rewrite(rawURL string) (string, error) {
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return "", fmt.Errorf("parsing request URL: %w", err)
	}
	base, err := url.Parse(r.Target.BaseURL)
	if err != nil {
		return "", fmt.Errorf("parsing target URL: %w", err)
	}

	path := parsed.Path
	if prefix := r.prefixPath(); prefix != "" {
		switch {
		case r.Target.ReplacePrefix != "":
			path = singleJoiningSlash(r.Target.ReplacePrefix, strings.TrimPrefix(path, prefix))
		case r.Target.StripPrefix:
			path = strings.TrimPrefix(path, prefix)
		}
	}
	if !strings.HasPrefix(path, "/") {
		path = "/" + path
	}

	query := parsed.Query()
	for _, key := range r.Query.Remove {
		query.Del(key)
	}
	for key, value := range r.Query.Set {
		query.Set(key, value)
	}

	target := *base
	target.Path = singleJoiningSlash(base.Path, path)
	target.RawQuery = query.Encode()
	return target.String(), nil
}

// prefixPath is the path part of a prefix match: `https://host/assets` strips
// `/assets`, while a bare `/tiles` strips `/tiles`.
func (r Rule) prefixPath() string {
	if r.Match.Type != MatchPrefix {
		return ""
	}
	parsed, err := url.Parse(r.Match.Value)
	if err != nil {
		return ""
	}
	if parsed.Host != "" {
		return parsed.Path
	}
	return r.Match.Value
}

func singleJoiningSlash(left, right string) string {
	switch {
	case strings.HasSuffix(left, "/") && strings.HasPrefix(right, "/"):
		return left + right[1:]
	case !strings.HasSuffix(left, "/") && !strings.HasPrefix(right, "/"):
		return left + "/" + right
	}
	return left + right
}

// globToRegexp turns a shell-style pattern into a matcher. `*` matches any run
// of characters, `?` matches one; everything else is literal.
func globToRegexp(pattern string) (*regexp.Regexp, error) {
	var builder strings.Builder
	builder.WriteString("^")
	for _, r := range pattern {
		switch r {
		case '*':
			builder.WriteString(".*")
		case '?':
			builder.WriteString(".")
		default:
			builder.WriteString(regexp.QuoteMeta(string(r)))
		}
	}
	builder.WriteString("$")
	return regexp.Compile(builder.String())
}
