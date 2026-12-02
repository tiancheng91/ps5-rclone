package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/cache"
	"github.com/rclone/rclone/fs/config"
	"github.com/rclone/rclone/fs/config/obscure"
	"github.com/rclone/rclone/fs/fspath"
	"github.com/rclone/rclone/fs/rc"
	"github.com/unknwon/goconfig"
)

var configTextMu sync.Mutex

func plaintext(s string) error {
	if len(s) > 4<<20 || !utf8.ValidString(s) || strings.ContainsRune(s, 0) {
		return fmt.Errorf("expected a UTF-8 config of at most 4 MiB")
	}
	for _, line := range strings.Split(s, "\n") {
		if strings.HasPrefix(strings.TrimSpace(line), "RCLONE_ENCRYPT_V") {
			return fmt.Errorf("encrypted configuration requires rclone config")
		}
	}
	return nil
}

func configText(ctx context.Context, in rc.Params) (rc.Params, error) {
	configTextMu.Lock()
	defer configTextMu.Unlock()
	path := config.GetConfigPath()
	if path == "" {
		return nil, fmt.Errorf("no configuration path")
	}
	if fi, err := os.Lstat(path); err == nil && (!fi.Mode().IsRegular() || fi.Size() > 4<<20) {
		return nil, fmt.Errorf("expected a regular config file of at most 4 MiB")
	}
	old, err := os.ReadFile(path)
	if err != nil && !os.IsNotExist(err) {
		return nil, err
	}
	if err := plaintext(string(old)); err != nil {
		return nil, err
	}
	revision := fmt.Sprintf("%x", sha256.Sum256(old))
	_, writeText := in["text"]
	name, edit := in["name"].(string)
	if !writeText && !edit {
		if in["revisionOnly"] == true {
			return rc.Params{"revision": revision}, nil
		}
		return rc.Params{"text": string(old), "revision": revision}, nil
	}
	expected, err := in.GetString("revision")
	if err != nil || expected != revision {
		return nil, fmt.Errorf("configuration changed; reopen the editor")
	}
	s, err := in.GetString("text")
	if edit {
		cfg, parseErr := goconfig.LoadFromReader(bytes.NewReader(old))
		if parseErr != nil {
			return nil, fmt.Errorf("invalid INI syntax")
		}
		backend, err := cfg.GetValue(name, "type")
		if err != nil {
			return nil, fmt.Errorf("storage no longer exists")
		}
		provider, err := fs.Find(backend)
		if err != nil {
			return nil, err
		}
		var changes map[string]string
		if err := in.GetStruct("changes", &changes); err != nil {
			return nil, err
		}
		for key, value := range changes {
			if key == "type" || key == "" || strings.ContainsAny(key, "\r\n=") || strings.ContainsAny(value, "\r\n") {
				return nil, fmt.Errorf("invalid field")
			}
			for _, opt := range provider.Options {
				if opt.Name == key && opt.IsPassword && value != "" {
					value, err = obscure.Obscure(value)
					if err != nil {
						return nil, err
					}
					break
				}
			}
			cfg.SetValue(name, key, value)
		}
		var buf bytes.Buffer
		if err := goconfig.SaveConfigData(cfg, &buf); err != nil {
			return nil, err
		}
		s = buf.String()
	} else if err != nil {
		return nil, err
	}
	if err = plaintext(s); err != nil {
		return nil, err
	}
	cfg, err := goconfig.LoadFromReader(strings.NewReader(s))
	if err != nil {
		return nil, fmt.Errorf("invalid INI syntax")
	}
	for _, name := range cfg.GetSectionList() {
		if name == "RCLONE_CONFIG" {
			continue
		}
		t, err := cfg.GetValue(name, "type")
		if err != nil || fspath.CheckConfigName(name) != nil {
			return nil, fmt.Errorf("invalid storage section or missing type")
		}
		if _, err = fs.Find(t); err != nil {
			return nil, fmt.Errorf("unsupported backend in section %q", name)
		}
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".rclone-conf-*")
	if err != nil {
		return nil, err
	}
	defer os.Remove(tmp.Name())
	if _, err = tmp.WriteString(s); err == nil {
		err = tmp.Sync()
	}
	closeErr := tmp.Close()
	if err != nil {
		return nil, err
	}
	if closeErr != nil {
		return nil, closeErr
	}
	if err = os.Rename(tmp.Name(), path); err != nil {
		return nil, err
	}
	if err = config.Data().Load(); err != nil {
		return nil, err
	}
	cache.Clear()
	return rc.Params{}, nil
}
