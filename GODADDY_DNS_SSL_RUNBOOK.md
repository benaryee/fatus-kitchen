# GoDaddy DNS and SSL Notice

This legacy filename is retained for compatibility, but its v1.6 parking-IP instructions have been removed.

Use `PRODUCTION_CUTOVER_RUNBOOK_v1.8.0.md` for production. The required web records are:

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `@` | `REAL_VPS_PUBLIC_IP` | 600 seconds or lowest available |
| CNAME | `www` | `@` | 600 seconds or lowest available |

Never use GoDaddy parking destinations `15.197.148.33` or `3.33.130.190` as the Fatu Kitchen application host. Preserve the nameservers, MX, SPF, DKIM, DMARC, and unrelated TXT records.

Caddy automatically obtains and renews public certificates after the records resolve to the real VPS and inbound ports 80/443 are reachable. Verification commands are packaged in `scripts/verify-production.sh`.
