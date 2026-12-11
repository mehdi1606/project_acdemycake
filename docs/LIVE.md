# Premium lives (LiveKit)

Admins schedule a live and choose the host (an instructor or admin). Only members with an
active membership can book a seat, up to the live's capacity. The backend gives a LiveKit
join token only to the host, staff, or a registered member whose membership is still active,
and only from shortly before the start (host: 60 min, members: 15 min) until the end
(+30 min grace). Chat and questions travel inside the LiveKit room.

Each live has an audience: **Everyone** (members with an active membership) or **Test (staff
only)**: only instructors and admins see, book and join it, and members are never notified.
Any admin (not only super admins) manages lives at `/admin/lives`; the cover picture is uploaded
(`POST /api/v1/admin/lives/cover`, JPG/PNG/WebP, 8 MB, stored under `/files/lives/`).

## Pieces

| Piece | Where |
|---|---|
| Tables `live_sessions`, `live_registrations` | `V58__live_sessions.sql`; audience + 300 cap in `V60__live_audience.sql`; stage guest in `V62__live_stage_guest.sql` |
| Rules, tokens, notices | `LiveSessionService`, `LiveKitTokenService`, `LiveKitRoomApi`, `LiveNoticeJob`, `LiveBroadcastNotifier` |
| API | `LiveSessionController`: `/api/v1/lives/**` (signed in), `/api/v1/admin/lives/**` (admin) |
| Pages | `/lives` (members), `/lives/:id/watch` (room / host studio), `/admin/lives` |
| Browser SDK | `livekit-client`, copied to `public/vendor/` by `scripts/copy-livekit.js` before start/build |
| Media server | `livekit` service in `docker-compose.yml` (profile `live`), config `livekit/livekit.yaml` |
| Signalling proxy | nginx `location ^~ /livekit/` → `livekit:7880` |

Notifications (English + Arabic, bell and phone): new live announced to every member with an
active membership ~5 min after the admin's last edit; booking confirmation; new time; cancelled;
one hour before (registrants and host); "we are live" when the host presses Go live, sent in the
background to every member with an active membership (test lives: instructors and admins only).

## Capacity and picture quality

The host's camera is published in **Full HD 1080p** by default, or **4K (2160p)** when the host picks
it in the studio and their camera and upload allow it. It is sent with simulcast, so the server
holds several layers and gives each viewer the one that fits the size of their picture and their
connection (`adaptiveStream`, `dynacast`, congestion control in `livekit.yaml`):

| Host setting | Layers sent by the host | Host upload needed |
|---|---|---|
| Full HD (default) | 360p · 720p · 1080p | ~6 Mbit/s |
| 4K | 720p · 1080p · 2160p | ~14 Mbit/s |

What each viewer costs the server (outgoing), roughly:

| Viewer gets | Per viewer | 300 viewers |
|---|---|---|
| 360p (small phone picture) | 0.5 Mbit/s | 150 Mbit/s |
| 720p (phone full screen, laptop window) | 1.7 Mbit/s | 510 Mbit/s |
| 1080p (computer / TV full screen) | 3–3.5 Mbit/s | ~1 Gbit/s: **the whole link** |
| 4K | 8–10 Mbit/s | 3 Gbit/s: **impossible** |

The server has a 1 Gbit/s link. In practice a live audience is mostly phones (360p–720p), so 300
seats fit; if very many people watch full screen on large screens, congestion control steps some of
them down to 720p instead of letting the link saturate. **4K is the host's top layer only**: viewers
ask for layers at one pixel per screen pixel, so only someone watching on a true 4K-wide screen pulls
it; nobody else does. 4K for everyone would need a CDN, not this server.

When a guest is on stage (below), each viewer also receives the guest's camera (720p, ~1 Mbit/s for
the half-screen tile), so a split-screen live costs about 30–50% more per viewer.

A live has at most **300 seats**: a hard cap in the server (`LiveSessionService.HARD_CAP`) and in the
form. `LIVEKIT_MAX_CAPACITY` (default 300) can only lower it. `room.max_participants: 350` in
`livekit.yaml` is a safety net above it (staff and the host do not take seats), and
`limit.bytes_per_sec` (800 Mbit/s) stops new tracks before the link is full.

## Start time

The host's studio opens 60 minutes early for camera and sound checks: the camera preview stays in
the host's browser and the host's token has no publish right yet, so nothing reaches members.
**Go live** unlocks at the start time (the button shows a countdown); the server refuses
`/go-live` (and the admin status LIVE) before `startAt`, then grants the host publish rights
through the LiveKit API.

## Guest on stage (like Instagram Live)

A member in a live taps **Ask to join**; the request reaches the host as a LiveKit data message
(topic `saralowe-stage`, only a hint). The host taps **Bring on stage**: the backend
(`POST /api/v1/lives/{id}/stage/{userId}`) checks the person may be there (registered member with
an active membership, or staff), then calls LiveKit `RoomService/UpdateParticipant`
(`LiveKitRoomApi`, internal address `LIVEKIT_API_URL`, default `http://livekit:7880`) to let that one
person publish camera and microphone. Browsers cannot give themselves this right: member tokens
never carry `canPublish`, and `canUpdateOwnMetadata` is off. **One guest at a time**: bringing
someone else on first takes the right back from the current guest. The host (or an admin) removes
the guest at any moment, and the guest can leave (`DELETE /api/v1/lives/{id}/stage`). The guest is
stored in `live_sessions.stage_guest_id` (`V62__live_stage_guest.sql`), so a guest who refreshes
gets a token with camera and microphone again, and nobody else does.

## Full screen

In full screen, comments and questions float over the video at the bottom left, the oldest fading
out, with a compact comment bar at the bottom (? turns the message into a question for the chef).
The swan button sends SARALÖWE swans (the toile swan, `Graphics Elements-20.svg`) that rise over
the picture for everyone in the room (data topic `saralowe-react`, best effort).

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
