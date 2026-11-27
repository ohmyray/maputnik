package main

import (
	"log"
	"path/filepath"

	"github.com/egoist/mygo"

	"maputnik/desktop-mygo/internal/httpsrv"
	"maputnik/desktop-mygo/internal/proxy"
	"maputnik/desktop-mygo/internal/store"
)

const version = "0.0.0-p0"

func main() {
	if !mygo.App.RequestSingleInstanceLock() {
		return
	}
	mygo.App.OnSecondInstance(func(_ []string, _ string) {
		mygo.App.Focus()
	})

	dataDir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		log.Fatalf("locating the user data directory: %v", err)
	}
	styles, err := store.Open(filepath.Join(dataDir, "styles"))
	if err != nil {
		log.Fatalf("opening the style library: %v", err)
	}
	rules, err := proxy.Open(filepath.Join(dataDir, "proxy", "rules.json"))
	if err != nil {
		log.Fatalf("opening the proxy rules: %v", err)
	}

	srv, err := httpsrv.Start(httpsrv.Options{
		Version: version,
		DataDir: dataDir,
		Styles:  styles,
		Rules:   rules,
	})
	if err != nil {
		log.Fatalf("starting loopback server: %v", err)
	}
	log.Printf("data plane listening on %s", srv.BaseURL())
	log.Printf("style library in %s", styles.Dir())

	mygo.App.OnQuit(func() {
		_ = srv.Close()
	})

	mygo.App.WhenReady(func() {
		mygo.NewWindow(mygo.WindowOptions{
			Title:     "Maputnik",
			Width:     1280,
			Height:    800,
			MinWidth:  960,
			MinHeight: 600,
			StateKey:  "main",
			URL:       "/?" + srv.WindowQuery(),
		})
	})
	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
