package httpsrv

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"maputnik/desktop-mygo/internal/proxy"
)

// defaultProxyTimeout caps one forwarded request when the rule sets none.
const defaultProxyTimeout = 30 * time.Second

func (s *Server) handleListRules(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"rules": s.rules.Rules()})
}

func (s *Server) handleReplaceRules(w http.ResponseWriter, r *http.Request) {
	var payload struct {
		Rules []proxy.Rule `json:"rules"`
	}
	if err := readJSON(r, &payload); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	if err := s.rules.Replace(payload.Rules); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_rules", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"rules": s.rules.Rules()})
}

// handleTestRule runs one request through the engine and reports what would
// happen, without streaming the body back.
func (s *Server) handleTestRule(w http.ResponseWriter, r *http.Request) {
	var payload struct {
		URL      string `json:"url"`
		Resource string `json:"resource"`
	}
	if err := readJSON(r, &payload); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	if payload.URL == "" {
		writeError(w, http.StatusBadRequest, "missing url", "")
		return
	}

	report := map[string]any{"url": payload.URL}
	rule, ok := s.rules.Match(payload.URL, payload.Resource)
	if !ok {
		report["matched"] = false
		writeJSON(w, http.StatusOK, report)
		return
	}
	report["matched"] = true
	report["rule"] = map[string]string{"id": rule.ID, "name": rule.Name}

	target, err := rule.Rewrite(payload.URL)
	if err != nil {
		report["error"] = err.Error()
		writeJSON(w, http.StatusOK, report)
		return
	}
	report["target"] = target

	started := time.Now()
	status, err := s.forwardProbe(r, rule, target)
	report["durationMs"] = time.Since(started).Milliseconds()
	if err != nil {
		report["error"] = err.Error()
	} else {
		report["status"] = status
	}
	writeJSON(w, http.StatusOK, report)
}

// handleProxy forwards a request. With a `rule` parameter the rule's rewrite and
// headers apply; without one it is a plain forward.
func (s *Server) handleProxy(w http.ResponseWriter, r *http.Request) {
	target := r.URL.Query().Get("url")
	if target == "" {
		writeError(w, http.StatusBadRequest, "missing url", "")
		return
	}

	var rule proxy.Rule
	if id := r.URL.Query().Get("rule"); id != "" {
		found, ok := s.ruleByID(id)
		if !ok {
			writeError(w, http.StatusNotFound, "rule_not_found", id)
			return
		}
		rule = found
		rewritten, err := rule.Rewrite(target)
		if err != nil {
			writeError(w, http.StatusBadRequest, "rewrite_failed", err.Error())
			return
		}
		target = rewritten
	}

	parsed, err := url.Parse(target)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		writeError(w, http.StatusBadRequest, "unsupported url", target)
		return
	}

	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, parsed.String(), nil)
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad request", err.Error())
		return
	}
	copyRequestHeaders(req, r)
	applyRuleHeaders(req, rule)

	client := &http.Client{Timeout: timeoutFor(rule)}
	res, err := client.Do(req)
	if err != nil {
		writeError(w, http.StatusBadGateway, "upstream failed", err.Error())
		return
	}
	defer res.Body.Close()

	copyResponseHeaders(w, res)
	w.WriteHeader(res.StatusCode)
	_, _ = io.Copy(w, io.LimitReader(res.Body, maxProxyBytes))
}

func (s *Server) ruleByID(id string) (proxy.Rule, bool) {
	for _, rule := range s.rules.Rules() {
		if rule.ID == id {
			return rule, true
		}
	}
	return proxy.Rule{}, false
}

// forwardProbe performs the request to report a status, discarding the body.
func (s *Server) forwardProbe(r *http.Request, rule proxy.Rule, target string) (int, error) {
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, target, nil)
	if err != nil {
		return 0, fmt.Errorf("building probe request: %w", err)
	}
	applyRuleHeaders(req, rule)

	client := &http.Client{Timeout: timeoutFor(rule)}
	res, err := client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("probing %s: %w", target, err)
	}
	defer res.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 1<<20))
	return res.StatusCode, nil
}

func applyRuleHeaders(req *http.Request, rule proxy.Rule) {
	for _, name := range rule.Headers.Remove {
		req.Header.Del(name)
	}
	for name, value := range rule.Headers.Set {
		req.Header.Set(name, value)
	}
}

func copyRequestHeaders(req, from *http.Request) {
	if ua := from.Header.Get("User-Agent"); ua != "" {
		req.Header.Set("User-Agent", ua)
	}
	if accept := from.Header.Get("Accept"); accept != "" {
		req.Header.Set("Accept", accept)
	}
}

func copyResponseHeaders(w http.ResponseWriter, res *http.Response) {
	for _, header := range []string{"Content-Type", "Content-Encoding", "ETag", "Last-Modified", "Cache-Control"} {
		if value := res.Header.Get(header); value != "" {
			w.Header().Set(header, value)
		}
	}
}

func timeoutFor(rule proxy.Rule) time.Duration {
	if rule.TimeoutMS > 0 {
		return time.Duration(rule.TimeoutMS) * time.Millisecond
	}
	return defaultProxyTimeout
}
