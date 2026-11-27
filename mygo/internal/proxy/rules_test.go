package proxy_test

import (
	"errors"
	"path/filepath"
	"testing"

	"maputnik/desktop-mygo/internal/proxy"
)

func remoteRule(id string, match proxy.Match, target proxy.Target) proxy.Rule {
	return proxy.Rule{
		ID:      id,
		Name:    id,
		Enabled: true,
		Scope:   proxy.ScopeAll,
		Match:   match,
		Target:  target,
	}
}

func TestPrefixMatchRewritesThePath(t *testing.T) {
	rule := remoteRule("tiles",
		proxy.Match{Type: proxy.MatchPrefix, Value: "https://tiles.example.com/"},
		proxy.Target{Kind: "remote", BaseURL: "http://127.0.0.1:8080/v3", StripPrefix: true},
	)

	got, err := rule.Rewrite("https://tiles.example.com/roads/1/2/3.pbf?token=a")
	if err != nil {
		t.Fatalf("Rewrite: %v", err)
	}
	want := "http://127.0.0.1:8080/v3/roads/1/2/3.pbf?token=a"
	if got != want {
		t.Fatalf("Rewrite returned %q, want %q", got, want)
	}
}

func TestReplacePrefixWinsOverStrip(t *testing.T) {
	rule := remoteRule("rewrite",
		proxy.Match{Type: proxy.MatchPrefix, Value: "https://cdn.example.com/assets"},
		proxy.Target{Kind: "remote", BaseURL: "http://mirror.local", StripPrefix: true, ReplacePrefix: "/static"},
	)

	got, err := rule.Rewrite("https://cdn.example.com/assets/tiles/0/0/0.pbf")
	if err != nil {
		t.Fatalf("Rewrite: %v", err)
	}
	if want := "http://mirror.local/static/tiles/0/0/0.pbf"; got != want {
		t.Fatalf("Rewrite returned %q, want %q", got, want)
	}
}

func TestQueryOperationsApply(t *testing.T) {
	rule := remoteRule("query",
		proxy.Match{Type: proxy.MatchPrefix, Value: "https://tiles.example.com/"},
		proxy.Target{Kind: "remote", BaseURL: "https://tiles.example.com/"},
	)
	rule.Query = proxy.QueryOps{
		Set:    map[string]string{"key": "secret", "lang": "en"},
		Remove: []string{"token"},
	}

	got, err := rule.Rewrite("https://tiles.example.com/0/0/0.pbf?token=leak")
	if err != nil {
		t.Fatalf("Rewrite: %v", err)
	}
	if want := "https://tiles.example.com/0/0/0.pbf?key=secret&lang=en"; got != want {
		t.Fatalf("Rewrite returned %q, want %q", got, want)
	}
}

func TestMatchTypes(t *testing.T) {
	cases := []struct {
		name  string
		match proxy.Match
		url   string
		want  bool
	}{
		{"prefix", proxy.Match{Type: proxy.MatchPrefix, Value: "https://a.example/"}, "https://a.example/x", true},
		{"prefix miss", proxy.Match{Type: proxy.MatchPrefix, Value: "https://a.example/"}, "https://b.example/x", false},
		{"host", proxy.Match{Type: proxy.MatchHost, Value: "a.example:8080"}, "https://a.example:8080/x", true},
		{"host miss", proxy.Match{Type: proxy.MatchHost, Value: "a.example"}, "https://a.example:8080/x", false},
		{"glob", proxy.Match{Type: proxy.MatchGlob, Value: "https://*.example/tiles/*"}, "https://cdn.example/tiles/0/0/0.pbf", true},
		{"glob miss", proxy.Match{Type: proxy.MatchGlob, Value: "https://*.example/tiles/*"}, "https://cdn.example/sprites/x.png", false},
		{"regex", proxy.Match{Type: proxy.MatchRegex, Value: `/tiles/\d+/\d+/\d+\.pbf`}, "https://a.example/tiles/1/2/3.pbf", true},
		{"disabled", proxy.Match{Type: proxy.MatchPrefix, Value: "https://"}, "https://a.example", false},
	}

	for _, testCase := range cases {
		rule := remoteRule("r", testCase.match, proxy.Target{Kind: "remote", BaseURL: "https://target.example"})
		rule.Enabled = testCase.name != "disabled"
		if got := rule.Matches(testCase.url); got != testCase.want {
			t.Errorf("%s: Matches(%q) = %v, want %v", testCase.name, testCase.url, got, testCase.want)
		}
	}
}

func TestValidationRejectsUnusableRules(t *testing.T) {
	cases := map[string]proxy.Rule{
		"no id":       {Name: "x", Match: proxy.Match{Type: proxy.MatchPrefix, Value: "a"}, Target: proxy.Target{BaseURL: "https://a.example"}},
		"no name":     {ID: "x", Match: proxy.Match{Type: proxy.MatchPrefix, Value: "a"}, Target: proxy.Target{BaseURL: "https://a.example"}},
		"bad type":    {ID: "x", Name: "x", Match: proxy.Match{Type: "suffix", Value: "a"}, Target: proxy.Target{BaseURL: "https://a.example"}},
		"bad regex":   {ID: "x", Name: "x", Match: proxy.Match{Type: proxy.MatchRegex, Value: "("}, Target: proxy.Target{BaseURL: "https://a.example"}},
		"bad target":  {ID: "x", Name: "x", Match: proxy.Match{Type: proxy.MatchPrefix, Value: "a"}, Target: proxy.Target{BaseURL: "file:///etc"}},
		"bad kind":    {ID: "x", Name: "x", Match: proxy.Match{Type: proxy.MatchPrefix, Value: "a"}, Target: proxy.Target{Kind: "dir", BaseURL: "https://a.example"}},
		"empty match": {ID: "x", Name: "x", Match: proxy.Match{Type: proxy.MatchPrefix}, Target: proxy.Target{BaseURL: "https://a.example"}},
	}

	for name, rule := range cases {
		if err := rule.Validate(); !errors.Is(err, proxy.ErrInvalidRule) {
			t.Errorf("%s: Validate() = %v, want ErrInvalidRule", name, err)
		}
	}
}

func TestStorePersistsAndKeepsOrder(t *testing.T) {
	path := filepath.Join(t.TempDir(), "proxy", "rules.json")
	store, err := proxy.Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	if len(store.Rules()) != 0 {
		t.Fatalf("new store holds %d rules, want 0", len(store.Rules()))
	}

	first := remoteRule("first", proxy.Match{Type: proxy.MatchHost, Value: "a.example"}, proxy.Target{BaseURL: "https://one.example"})
	second := remoteRule("second", proxy.Match{Type: proxy.MatchPrefix, Value: "https://a.example/"}, proxy.Target{BaseURL: "https://two.example"})
	if err := store.Replace([]proxy.Rule{first, second}); err != nil {
		t.Fatalf("Replace: %v", err)
	}

	reopened, err := proxy.Open(path)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	if len(reopened.Rules()) != 2 || reopened.Rules()[0].ID != "first" {
		t.Fatalf("reopened rules = %v, want first then second", reopened.Rules())
	}

	matched, ok := reopened.Match("https://a.example/0/0/0.pbf", "")
	if !ok || matched.ID != "first" {
		t.Fatalf("Match chose %q (ok=%v), want the first rule", matched.ID, ok)
	}
}

func TestStoreRejectsDuplicatesAndLeavesTheFileAlone(t *testing.T) {
	path := filepath.Join(t.TempDir(), "rules.json")
	store, err := proxy.Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	rule := remoteRule("dup", proxy.Match{Type: proxy.MatchPrefix, Value: "https://a/"}, proxy.Target{BaseURL: "https://b.example"})

	if err := store.Replace([]proxy.Rule{rule, rule}); err == nil {
		t.Fatal("Replace accepted a duplicate id")
	}
	if len(store.Rules()) != 0 {
		t.Fatal("a rejected replace changed the in-memory rules")
	}
}

func TestScopeFiltersRules(t *testing.T) {
	path := filepath.Join(t.TempDir(), "rules.json")
	store, err := proxy.Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	rule := remoteRule("sprites", proxy.Match{Type: proxy.MatchPrefix, Value: "https://cdn.example/"}, proxy.Target{BaseURL: "https://mirror.example"})
	rule.Scope = "sprites"
	if err := store.Replace([]proxy.Rule{rule}); err != nil {
		t.Fatalf("Replace: %v", err)
	}

	if _, ok := store.Match("https://cdn.example/sprite.png", "tiles"); ok {
		t.Fatal("a sprites rule matched a tiles request")
	}
	if _, ok := store.Match("https://cdn.example/sprite.png", "sprites"); !ok {
		t.Fatal("a sprites rule did not match a sprites request")
	}
}
