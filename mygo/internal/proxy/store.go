package proxy

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

// ScopeAll applies a rule to every resource kind.
const ScopeAll = "all"

// Store keeps the rules in memory and in one JSON file.
type Store struct {
	mu    sync.RWMutex
	path  string
	rules []Rule
}

type fileFormat struct {
	Rules []Rule `json:"rules"`
}

// Open loads the rules from path, treating a missing file as an empty list.
func Open(path string) (*Store, error) {
	store := &Store{path: path}
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return store, nil
	}
	if err != nil {
		return nil, fmt.Errorf("reading proxy rules: %w", err)
	}
	var file fileFormat
	if err := json.Unmarshal(raw, &file); err != nil {
		return nil, fmt.Errorf("decoding proxy rules: %w", err)
	}
	store.rules = file.Rules
	return store, nil
}

// Rules returns a copy of the ordered rule list.
func (s *Store) Rules() []Rule {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]Rule, len(s.rules))
	copy(out, s.rules)
	return out
}

// Replace validates and persists the whole list, keeping its order.
func (s *Store) Replace(rules []Rule) error {
	seen := make(map[string]struct{}, len(rules))
	for index, rule := range rules {
		if err := rule.Validate(); err != nil {
			return fmt.Errorf("rule %d: %w", index, err)
		}
		if _, ok := seen[rule.ID]; ok {
			return fmt.Errorf("%w: duplicate id %q", ErrInvalidRule, rule.ID)
		}
		seen[rule.ID] = struct{}{}
	}

	if err := s.save(rules); err != nil {
		return err
	}
	s.mu.Lock()
	s.rules = rules
	s.mu.Unlock()
	return nil
}

// Match returns the first enabled rule that applies to the URL and resource
// kind. An empty resource kind matches every scope.
func (s *Store) Match(rawURL, resource string) (Rule, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, rule := range s.rules {
		if !scopeApplies(rule.Scope, resource) {
			continue
		}
		if rule.Matches(rawURL) {
			return rule, true
		}
	}
	return Rule{}, false
}

func scopeApplies(scope, resource string) bool {
	scope = strings.ToLower(strings.TrimSpace(scope))
	if scope == "" || scope == ScopeAll || resource == "" {
		return true
	}
	return scope == strings.ToLower(resource)
}

func (s *Store) save(rules []Rule) error {
	if err := os.MkdirAll(filepath.Dir(s.path), 0o755); err != nil {
		return fmt.Errorf("creating proxy directory: %w", err)
	}
	body, err := json.MarshalIndent(fileFormat{Rules: rules}, "", "  ")
	if err != nil {
		return fmt.Errorf("encoding proxy rules: %w", err)
	}
	body = append(body, '\n')

	tmp, err := os.CreateTemp(filepath.Dir(s.path), ".rules-*")
	if err != nil {
		return fmt.Errorf("creating temporary file: %w", err)
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(body); err != nil {
		tmp.Close()
		return fmt.Errorf("writing proxy rules: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("closing proxy rules: %w", err)
	}
	if err := os.Rename(tmp.Name(), s.path); err != nil {
		return fmt.Errorf("replacing proxy rules: %w", err)
	}
	return nil
}
