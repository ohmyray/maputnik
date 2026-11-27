package store_test

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"maputnik/desktop-mygo/internal/store"
)

const sampleStyle = `{"version":8,"id":"demo","sources":{},"layers":[]}`

func openTemp(t *testing.T) *store.Store {
	t.Helper()
	styles, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	return styles
}

func TestWriteThenReadRoundTrips(t *testing.T) {
	styles := openTemp(t)

	if err := styles.Write("demo", []byte(sampleStyle)); err != nil {
		t.Fatalf("Write: %v", err)
	}
	body, err := styles.Read("demo")
	if err != nil {
		t.Fatalf("Read: %v", err)
	}
	if string(body) != sampleStyle {
		t.Fatalf("Read returned %q, want %q", body, sampleStyle)
	}
}

func TestWriteLeavesNoTemporaryFiles(t *testing.T) {
	styles := openTemp(t)
	if err := styles.Write("demo", []byte(sampleStyle)); err != nil {
		t.Fatalf("Write: %v", err)
	}

	items, err := os.ReadDir(styles.Dir())
	if err != nil {
		t.Fatalf("ReadDir: %v", err)
	}
	if len(items) != 1 || items[0].Name() != "demo.json" {
		t.Fatalf("directory holds %v, want only demo.json", names(items))
	}
}

func TestWriteRejectsBodiesThatAreNotJSONObjects(t *testing.T) {
	styles := openTemp(t)

	for _, body := range []string{"", "not json", `[1,2,3]`} {
		if err := styles.Write("demo", []byte(body)); err == nil {
			t.Fatalf("Write(%q) succeeded, want an error", body)
		}
	}
}

func TestIdsCannotEscapeTheDirectory(t *testing.T) {
	styles := openTemp(t)

	for _, id := range []string{"", " ", ".", "..", "../evil", "a/b", `a\b`, ".hidden", "a..b"} {
		if err := styles.Write(id, []byte(sampleStyle)); err == nil {
			t.Fatalf("Write(%q) succeeded, want an error", id)
		}
	}
	if _, err := os.Stat(filepath.Join(filepath.Dir(styles.Dir()), "evil.json")); err == nil {
		t.Fatal("a style escaped the store directory")
	}
}

func TestCreateRefusesToOverwrite(t *testing.T) {
	styles := openTemp(t)

	if err := styles.Create("demo", []byte(sampleStyle)); err != nil {
		t.Fatalf("Create: %v", err)
	}
	if err := styles.Create("demo", []byte(sampleStyle)); !errors.Is(err, store.ErrExists) {
		t.Fatalf("Create on an existing style returned %v, want ErrExists", err)
	}
}

func TestListReturnsNewestFirst(t *testing.T) {
	styles := openTemp(t)

	if err := styles.Write("older", []byte(sampleStyle)); err != nil {
		t.Fatalf("Write: %v", err)
	}
	if err := styles.Write("newer", []byte(sampleStyle)); err != nil {
		t.Fatalf("Write: %v", err)
	}
	base := time.Now().Add(-time.Hour)
	setModTime(t, styles.Dir(), "older", base)
	setModTime(t, styles.Dir(), "newer", base.Add(time.Minute))

	entries, err := styles.List()
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if len(entries) != 2 {
		t.Fatalf("List returned %d entries, want 2", len(entries))
	}
	if entries[0].ID != "newer" {
		t.Fatalf("List put %q first, want newer", entries[0].ID)
	}
}

func TestDeleteReportsMissingStyles(t *testing.T) {
	styles := openTemp(t)

	if err := styles.Delete("demo"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("Delete on a missing style returned %v, want ErrNotFound", err)
	}
	if err := styles.Write("demo", []byte(sampleStyle)); err != nil {
		t.Fatalf("Write: %v", err)
	}
	if err := styles.Delete("demo"); err != nil {
		t.Fatalf("Delete: %v", err)
	}
	if _, err := styles.Read("demo"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("Read after Delete returned %v, want ErrNotFound", err)
	}
}

func setModTime(t *testing.T, dir, id string, at time.Time) {
	t.Helper()
	path := filepath.Join(dir, id+".json")
	if err := os.Chtimes(path, at, at); err != nil {
		t.Fatalf("Chtimes: %v", err)
	}
}

func names(items []os.DirEntry) []string {
	out := make([]string, 0, len(items))
	for _, item := range items {
		out = append(out, item.Name())
	}
	return out
}
