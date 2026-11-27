package httpsrv

import (
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/fsnotify/fsnotify"
	"github.com/gorilla/websocket"
)

// upgrader accepts any origin: the page lives on another origin (the dev server
// or mygo.localhost), the server listens on loopback, and every request carries
// the session token.
var upgrader = websocket.Upgrader{
	CheckOrigin: func(*http.Request) bool { return true },
}

type hub struct {
	mu    sync.Mutex
	conns map[*websocket.Conn]struct{}
}

func newHub() *hub {
	return &hub{conns: map[*websocket.Conn]struct{}{}}
}

func (h *hub) add(conn *websocket.Conn) {
	h.mu.Lock()
	h.conns[conn] = struct{}{}
	h.mu.Unlock()
}

func (h *hub) remove(conn *websocket.Conn) {
	h.mu.Lock()
	delete(h.conns, conn)
	h.mu.Unlock()
	_ = conn.Close()
}

func (h *hub) broadcast(payload []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for conn := range h.conns {
		if err := conn.WriteMessage(websocket.TextMessage, payload); err != nil {
			_ = conn.Close()
			delete(h.conns, conn)
		}
	}
}

// handleWS streams a style whenever it changes on disk, so an editor kept open
// next to the app sees external edits.
func (s *Server) handleWS(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		// Upgrade has already answered the request.
		return
	}
	s.hub.add(conn)
	defer s.hub.remove(conn)

	// The client never sends anything; reading only detects the close.
	for {
		if _, _, err := conn.ReadMessage(); err != nil {
			return
		}
	}
}

// markWritten records content this app just wrote, so the watcher does not echo
// the user's own edits back at them.
func (s *Server) markWritten(id string, body []byte) {
	s.contentMu.Lock()
	s.lastContent[filepath.Join(s.styles.Dir(), id+".json")] = append([]byte(nil), body...)
	s.contentMu.Unlock()
}

// watchStyles broadcasts style files changed by other programs.
func (s *Server) watchStyles() {
	watcher, err := fsnotify.NewWatcher()
	if err != nil {
		return
	}
	if err := watcher.Add(s.styles.Dir()); err != nil {
		_ = watcher.Close()
		return
	}
	s.watcher = watcher

	for {
		select {
		case <-s.done:
			return
		case event, ok := <-watcher.Events:
			if !ok {
				return
			}
			if event.Op&(fsnotify.Write|fsnotify.Create|fsnotify.Rename) == 0 {
				continue
			}
			if filepath.Ext(event.Name) != ".json" {
				continue
			}
			s.broadcastFile(event.Name)
		case _, ok := <-watcher.Errors:
			if !ok {
				return
			}
		}
	}
}

func (s *Server) broadcastFile(path string) {
	body, err := os.ReadFile(path)
	if err != nil || len(body) == 0 {
		return
	}

	s.contentMu.Lock()
	if previous, ok := s.lastContent[path]; ok && string(previous) == string(body) {
		s.contentMu.Unlock()
		return
	}
	s.lastContent[path] = body
	s.contentMu.Unlock()

	// Give a sequence of writes the time to settle before reloading the page.
	time.Sleep(120 * time.Millisecond)
	if latest, err := os.ReadFile(path); err == nil {
		body = latest
	}
	s.hub.broadcast(body)
}
