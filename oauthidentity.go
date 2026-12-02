package main

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
)

// Use a provider account ID when present. Otherwise track the OAuth grant:
// access and expiry changes do not change its identity; a rotating refresh
// credential inherits the prior binding only through rclone's token writer.
func credentialKey(token map[string]any) string {
	for _, key := range []string{"refresh_token", "access_token"} {
		if value, ok := token[key].(string); ok && value != "" {
			return fmt.Sprintf("%x", sha256.Sum256([]byte(value)))
		}
	}
	return ""
}
func tokenAccount(raw string) string {
	var token map[string]any
	if json.Unmarshal([]byte(raw), &token) != nil {
		return fmt.Sprintf("opaque:%x", sha256.Sum256([]byte(raw)))
	}
	if id, ok := token["account_id"].(string); ok && id != "" {
		return "account:" + id
	}
	jwt, _ := token["id_token"].(string)
	parts := strings.Split(jwt, ".")
	if len(parts) == 3 {
		b, _ := base64.RawURLEncoding.DecodeString(parts[1])
		var claims struct{ Iss, Sub string }
		if json.Unmarshal(b, &claims) == nil && claims.Sub != "" {
			return "account:" + claims.Iss + "/" + claims.Sub
		}
	}
	key := credentialKey(token)
	if token["ps5_credential"] == key {
		if account, ok := token["ps5_grant"].(string); ok && account != "" {
			return account
		}
	}
	return "grant:" + key
}
func bindRefreshedToken(old, current string) string {
	var token map[string]any
	if json.Unmarshal([]byte(current), &token) != nil {
		return current
	}
	account := tokenAccount(old)
	if tokenAccount(current) == account {
		return current
	}
	token["ps5_credential"] = credentialKey(token)
	token["ps5_grant"] = account
	b, err := json.Marshal(token)
	if err != nil {
		return current
	}
	return string(b)
}
