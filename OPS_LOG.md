# AURA V2 — Ops Log

Maintained by: Antigravity (Ops Team)
Developer: Claude (all code changes in this repo)

**Rule**: This file tracks infrastructure fixes, deployment changes, and GCP/Firebase config changes only.
Any feature requests or code bugs → escalate to developer, do NOT edit source files.

---

## How to use this log

Each entry format:
```
## [DATE] — Short description
**What**: What was broken / what needed doing
**Fix**: What was done (commands run, configs changed, env vars set)
**Affected**: Which app(s) / service(s)
**Status**: ✅ Fixed | ⚠️ Workaround | ❌ Blocked
```

---

## Deployment Targets

| App | Firebase Hosting Target | Build Command | Build Output |
|---|---|---|---|
| Guest PWA | `guest` | `npm run build` | `dist/` |
| Admin Web | `admin` | `npm run build` | `dist/` |
| Staff App | `staff` | `npx expo export --platform web` | `dist/` |
| KDS | `kds` | `npm run build` | `dist/` |
| Backend | Cloud Run | `deploy.sh` | Docker image |

## Environment Variables Reference

### Backend (Cloud Run)
| Var | Description |
|---|---|
| `GOOGLE_CLOUD_PROJECT` | Firebase project ID |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to service account JSON |
| `GEMINI_API_KEY` | Gemini API key (Google AI Studio) |
| `JWT_SECRET` | Secret for room JWT signing |

### Guest PWA / Admin Web / KDS (Vite — prefix VITE_)
| Var | Description |
|---|---|
| `VITE_HOTEL_ID` | Default hotel ID |
| `VITE_BACKEND_URL` | Backend HTTP URL (Cloud Run) |
| `VITE_BACKEND_WS_URL` | Backend WebSocket URL (wss://) |
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase app ID |

### Staff App (Expo — prefix EXPO_PUBLIC_)
| Var | Description |
|---|---|
| `EXPO_PUBLIC_HOTEL_ID` | Default hotel ID |
| `EXPO_PUBLIC_BACKEND_URL` | Backend HTTP URL |

---

## Fixes Log

<!-- Antigravity: add entries below, newest first -->

