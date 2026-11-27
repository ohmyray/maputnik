// Package httpsrv runs the loopback HTTP data plane of the desktop app.
//
// Pages served from the MyGo frontend origin (mygo://localhost or
// http://mygo.localhost) cannot host an API: unknown paths fall back to
// index.html there. The API therefore lives on its own 127.0.0.1 port and is
// reached with a per-session token.
package httpsrv

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/fsnotify/fsnotify"

	"maputnik/desktop-mygo/internal/store"
)

// maxProxyBytes caps a single forwarded response.
const maxProxyBytes = 64 << 20

// Options configures the server.
type Options struct {
	Version string
	DataDir string
	Styles  *store.Store
}

// Server is the running loopback server.
type Server struct {
	ln    net.Listener
	srv   *http.Server
	token string
	opts  Options

	styles *store.Store
	hub    *hub

	contentMu   sync.Mutex
	lastContent map[string][]byte

	watcher   *fsnotify.Watcher
	done      chan struct{}
	closeOnce sync.Once
}

// Start binds to a free loopback port and serves in the background.
func Start(opts Options) (*Server, error) {
	token, err := newToken()
	if err != nil {
		return nil, err
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}

	s := &Server{
		ln:          ln,
		token:       token,
		opts:        opts,
		styles:      opts.Styles,
		hub:         newHub(),
		lastContent: map[string][]byte{},
		done:        make(chan struct{}),
	}

	mux := http.NewServeMux()
	mux.Handle("GET /api/health", s.auth(s.handleHealth))
	mux.Handle("GET /api/styles", s.auth(s.handleListStyles))
	mux.Handle("POST /api/styles", s.auth(s.handleCreateStyle))
	mux.Handle("GET /api/styles/{id}", s.auth(s.handleReadStyle))
	mux.Handle("PUT /api/styles/{id}", s.auth(s.handleWriteStyle))
	mux.Handle("DELETE /api/styles/{id}", s.auth(s.handleDeleteStyle))
	mux.Handle("/api/ws", s.auth(s.handleWS))
	mux.Handle("/proxy", s.auth(s.handleProxy))

	s.srv = &http.Server{
		Handler:           withCORS(mux),
		ReadHeaderTimeout: 5 * time.Second,
	}
	go func() {
		_ = s.srv.Serve(ln)
	}()
	if s.styles != nil {
		go s.watchStyles()
	}
	return s, nil
}

// BaseURL is the server's origin, without a trailing slash.
func (s *Server) BaseURL() string {
	return "http://" + s.ln.Addr().String()
}

// Token is the per-session secret required by /api and /proxy.
func (s *Server) Token() string {
	return s.token
}

// WindowQuery is the query string handed to the frontend so it can reach the
// API: ?api=<base>&token=<token>.
func (s *Server) WindowQuery() string {
	q := url.Values{}
	q.Set("api", s.BaseURL())
	q.Set("token", s.token)
	return q.Encode()
}

// Close shuts the listener, the watcher and every open websocket down.
func (s *Server) Close() error {
	s.closeOnce.Do(func() {
		close(s.done)
		if s.watcher != nil {
			_ = s.watcher.Close()
		}
	})
	return s.srv.Close()
}

func (s *Server) auth(next http.HandlerFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if got == "" {
			got = r.URL.Query().Get("token")
		}
		if subtle.ConstantTimeCompare([]byte(got), []byte(s.token)) != 1 {
			writeError(w, http.StatusUnauthorized, "unauthorized", "")
			return
		}
		next(w, r)
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"version": s.opts.Version,
		"port":    s.ln.Addr().(*net.TCPAddr).Port,
		"dataDir": s.opts.DataDir,
	})
}

// handleProxy forwards GET /proxy?url=<escaped> and returns the response body
// plus a subset of its headers. It is the primitive that lets the page reach
// origins the browser would refuse to read.
func (s *Server) handleProxy(w http.ResponseWriter, r *http.Request) {
	target := r.URL.Query().Get("url")
	if target == "" {
		writeError(w, http.StatusBadRequest, "missing url", "")
		return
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
	if ua := r.Header.Get("User-Agent"); ua != "" {
		req.Header.Set("User-Agent", ua)
	}
	if accept := r.Header.Get("Accept"); accept != "" {
		req.Header.Set("Accept", accept)
	}

	client := &http.Client{Timeout: 30 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		writeError(w, http.StatusBadGateway, "upstream failed", err.Error())
		return
	}
	defer res.Body.Close()

	for _, h := range []string{"Content-Type", "Content-Encoding", "ETag", "Last-Modified", "Cache-Control"} {
		if v := res.Header.Get(h); v != "" {
			w.Header().Set(h, v)
		}
	}
	w.WriteHeader(res.StatusCode)
	_, _ = io.Copy(w, io.LimitReader(res.Body, maxProxyBytes))
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Only the app's own pages may call these endpoints, and only the app
		// knows the token; the origin itself is not a security boundary here.
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		w.Header().Set("Access-Control-Allow-Methods", "GET, PUT, POST, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, code, detail string) {
	writeJSON(w, status, map[string]any{
		"error": map[string]string{"code": code, "message": http.StatusText(status), "detail": detail},
	})
}

func newToken() (string, error) {
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("generating token: %w", err)
	}
	return hex.EncodeToString(buf), nil
}
