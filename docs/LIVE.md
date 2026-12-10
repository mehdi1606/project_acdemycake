# Premium lives (LiveKit)

Admins schedule a live and choose the host (an instructor or admin). Only members with an
active membership can book a seat, up to the live's capacity. The backend gives a LiveKit
join token only to the host, staff, or a registered member whose membership is still active,
and only from shortly before the start (host: 60 min, members: 15 min) until the end
(+30 min grace). Chat and questions travel inside the LiveKit room.

## Pieces

| Piece | Where |
|---|---|
| Tables `live_sessions`, `live_registrations` | `academy-backend/.../db/migration/V58__live_sessions.sql` |
| Rules, tokens, notices | `LiveSessionService`, `LiveKitTokenService`, `LiveNoticeJob` |
| API | `LiveSessionController`: `/api/v1/lives/**` (signed in), `/api/v1/admin/lives/**` (admin) |
| Pages | `/lives` (members), `/lives/:id/watch` (room / host studio), `/admin/lives` |
| Browser SDK | `livekit-client`, copied to `public/vendor/` by `scripts/copy-livekit.js` before start/build |
| Media server | `livekit` service in `docker-compose.yml` (profile `live`), config `livekit/livekit.yaml` |
| Signalling proxy | nginx `location ^~ /livekit/` → `livekit:7880` |

Notifications (English + Arabic, bell and phone): new live announced to every member with an
active membership ~5 min after the admin's last edit; booking confirmation; new time; cancelled;
one hour before (registrants and host); "we are live" when the host presses Go live.

## Capacity

The server has a 1 Gbit/s link. One 720p viewer takes about 1.5 Mbit/s (phones on 360p take less,
thanks to simulcast), so ~450 viewers is the ceiling and 300 is a comfortable default.
`LIVEKIT_MAX_CAPACITY` (default 400) is the most seats an admin can give one live;
`room.max_participants: 450` in `livekit.yaml` is a safety net above it.

## Switching it on (server, needs the owner's OK first)

1. Generate a key pair (never commit it), and add to `/root/project_acdemycake/.env`:
   ```
   LIVEKIT_API_KEY=<random 16+ chars>
   LIVEKIT_API_SECRET=<random 48+ chars>
   COMPOSE_PROFILES=live
   ```
   e.g. `openssl rand -hex 8` for the key and `openssl rand -base64 36` for the secret.
2. Open the media ports in the Hetzner firewall (Robot → Firewall) if it is enabled:
   TCP 7881 and UDP 7882, incoming, from anywhere.
3. Deploy as usual (`docker compose up -d --build`). The backend gets `LIVEKIT_URL=/livekit`
   (the browser turns it into `wss://<current site>/livekit`).
4. Check: `docker logs academy-livekit` shows the node IP; `/admin/lives` no longer says
   "Streaming is not switched on".

Without the keys or the profile, everything else keeps working: lives can be scheduled and
booked, and the room says it cannot connect yet. nginx resolves `livekit` at request time,
so it starts even when the container is not running.

## Later

- TURN over TLS (for the rare networks that block UDP and port 7881).
- Replay recording with LiveKit Egress (extra container, ~1 CPU per recording).
