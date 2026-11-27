// Package store keeps the user's style files on disk.
//
// One JSON file per style, named after the style id. Writes go through a
// temporary file so a crash never leaves a half-written style behind.
package store

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

var (
	// ErrNotFound is returned when a style does not exist.
	ErrNotFound = errors.New("style not found")
	// ErrExists is returned when creating a style that already exists.
	ErrExists = errors.New("style already exists")
	// ErrInvalidID is returned for an id that is not a safe file name.
	ErrInvalidID = errors.New("invalid style id")
	// ErrTooLarge is returned for a style body above the size limit.
	ErrTooLarge = errors.New("style is too large")
)

// maxStyleBytes caps one style file.
const maxStyleBytes = 32 << 20

// Entry describes a style file without its content.
type Entry struct {
	ID        string    `json:"id"`
	Size      int64     `json:"size"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// Store is a directory of style files.
type Store struct {
	dir string
}

// Open returns a Store rooted at dir, creating it when missing.
func Open(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("creating style directory: %w", err)
	}
	return &Store{dir: dir}, nil
}

// Dir is the directory holding the style files.
func (s *Store) Dir() string {
	return s.dir
}

// List returns every style, most recently updated first.
func (s *Store) List() ([]Entry, error) {
	items, err := os.ReadDir(s.dir)
	if err != nil {
		return nil, fmt.Errorf("reading style directory: %w", err)
	}
	entries := make([]Entry, 0, len(items))
	for _, item := range items {
		name := item.Name()
		if item.IsDir() || !strings.HasSuffix(name, ".json") {
			continue
		}
		info, err := item.Info()
		if err != nil {
			continue
		}
		entries = append(entries, Entry{
			ID:        strings.TrimSuffix(name, ".json"),
			Size:      info.Size(),
			UpdatedAt: info.ModTime(),
		})
	}
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].UpdatedAt.Equal(entries[j].UpdatedAt) {
			return entries[i].ID < entries[j].ID
		}
		return entries[i].UpdatedAt.After(entries[j].UpdatedAt)
	})
	return entries, nil
}

// Read returns the raw JSON of one style.
func (s *Store) Read(id string) ([]byte, error) {
	name, err := normalizeID(id)
	if err != nil {
		return nil, err
	}
	body, err := os.ReadFile(filepath.Join(s.dir, name+".json"))
	if errors.Is(err, os.ErrNotExist) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("reading style %q: %w", name, err)
	}
	return body, nil
}

// Write replaces a style, creating it when missing.
func (s *Store) Write(id string, body []byte) error {
	name, err := normalizeID(id)
	if err != nil {
		return err
	}
	if err := validateBody(body); err != nil {
		return err
	}
	return s.writeAtomic(name, body)
}

// Create writes a style only when it does not exist yet.
func (s *Store) Create(id string, body []byte) error {
	name, err := normalizeID(id)
	if err != nil {
		return err
	}
	if err := validateBody(body); err != nil {
		return err
	}
	path := filepath.Join(s.dir, name+".json")
	if _, err := os.Stat(path); err == nil {
		return ErrExists
	} else if !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("checking style %q: %w", name, err)
	}
	return s.writeAtomic(name, body)
}

// Delete removes a style file.
func (s *Store) Delete(id string) error {
	name, err := normalizeID(id)
	if err != nil {
		return err
	}
	if err := os.Remove(filepath.Join(s.dir, name+".json")); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return ErrNotFound
		}
		return fmt.Errorf("deleting style %q: %w", name, err)
	}
	return nil
}

func (s *Store) writeAtomic(name string, body []byte) error {
	tmp, err := os.CreateTemp(s.dir, ".tmp-*")
	if err != nil {
		return fmt.Errorf("creating temporary file: %w", err)
	}
	tmpName := tmp.Name()
	defer os.Remove(tmpName)

	if _, err := tmp.Write(body); err != nil {
		tmp.Close()
		return fmt.Errorf("writing temporary file: %w", err)
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return fmt.Errorf("flushing temporary file: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("closing temporary file: %w", err)
	}
	if err := os.Rename(tmpName, filepath.Join(s.dir, name+".json")); err != nil {
		return fmt.Errorf("replacing style %q: %w", name, err)
	}
	return nil
}

func validateBody(body []byte) error {
	if len(body) == 0 {
		return errors.New("style body is empty")
	}
	if len(body) > maxStyleBytes {
		return ErrTooLarge
	}
	var probe map[string]any
	if err := json.Unmarshal(body, &probe); err != nil {
		return fmt.Errorf("style is not a JSON object: %w", err)
	}
	return nil
}

// normalizeID accepts only ids that map to a plain file name inside the
// directory, so a request can never escape it.
func normalizeID(id string) (string, error) {
	name := strings.TrimSpace(id)
	name = strings.TrimSuffix(name, ".json")
	if name == "" || len(name) > 128 {
		return "", ErrInvalidID
	}
	// Leading dots would hide the file or collide with the temporary files.
	if strings.HasPrefix(name, ".") || strings.Contains(name, "..") {
		return "", ErrInvalidID
	}
	for _, r := range name {
		switch {
		case r >= 'a' && r <= 'z':
		case r >= 'A' && r <= 'Z':
		case r >= '0' && r <= '9':
		case r == '-', r == '_', r == '.', r == ' ':
		default:
			return "", ErrInvalidID
		}
	}
	return name, nil
}
