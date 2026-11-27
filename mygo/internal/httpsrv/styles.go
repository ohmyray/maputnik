package httpsrv

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"

	"maputnik/desktop-mygo/internal/store"
)

// maxStyleBody caps a request body carrying a style.
const maxStyleBody = 32 << 20

// handleListStyles answers with the ids only, most recently updated first, the
// shape the editor expects. `?detail=1` adds size and modification time for the
// management panels.
func (s *Server) handleListStyles(w http.ResponseWriter, r *http.Request) {
	entries, err := s.styles.List()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "styles_unavailable", err.Error())
		return
	}
	if r.URL.Query().Get("detail") == "1" {
		writeJSON(w, http.StatusOK, entries)
		return
	}
	ids := make([]string, len(entries))
	for i, entry := range entries {
		ids[i] = entry.ID
	}
	writeJSON(w, http.StatusOK, ids)
}

func (s *Server) handleCreateStyle(w http.ResponseWriter, r *http.Request) {
	var payload struct {
		ID    string          `json:"id"`
		Style json.RawMessage `json:"style"`
	}
	if err := readJSON(r, &payload); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", err.Error())
		return
	}

	err := s.styles.Create(payload.ID, payload.Style)
	switch {
	case err == nil:
	case errors.Is(err, store.ErrExists):
		writeError(w, http.StatusConflict, "style_exists", payload.ID)
		return
	case errors.Is(err, store.ErrInvalidID), errors.Is(err, store.ErrTooLarge):
		writeError(w, http.StatusBadRequest, "invalid_style", err.Error())
		return
	default:
		writeError(w, http.StatusInternalServerError, "write_failed", err.Error())
		return
	}

	s.markWritten(payload.ID, payload.Style)
	writeJSON(w, http.StatusCreated, map[string]string{"id": payload.ID})
}

func (s *Server) handleReadStyle(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	body, err := s.styles.Read(id)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "style_not_found", id)
		return
	} else if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_style", err.Error())
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
}

func (s *Server) handleWriteStyle(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	body, err := io.ReadAll(io.LimitReader(r.Body, maxStyleBody+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", err.Error())
		return
	}

	err = s.styles.Write(id, body)
	switch {
	case err == nil:
	case errors.Is(err, store.ErrInvalidID), errors.Is(err, store.ErrTooLarge):
		writeError(w, http.StatusBadRequest, "invalid_style", err.Error())
		return
	default:
		writeError(w, http.StatusInternalServerError, "write_failed", err.Error())
		return
	}

	s.markWritten(id, body)
	writeJSON(w, http.StatusOK, map[string]any{
		"id":        id,
		"updatedAt": time.Now().UTC(),
	})
}

func (s *Server) handleDeleteStyle(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	err := s.styles.Delete(id)
	switch {
	case err == nil:
	case errors.Is(err, store.ErrNotFound):
		writeError(w, http.StatusNotFound, "style_not_found", id)
		return
	default:
		writeError(w, http.StatusBadRequest, "invalid_style", err.Error())
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func readJSON(r *http.Request, target any) error {
	decoder := json.NewDecoder(io.LimitReader(r.Body, maxStyleBody+1))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return fmt.Errorf("decoding request body: %w", err)
	}
	return nil
}
