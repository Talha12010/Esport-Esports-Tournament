# User Guide

ARENA X supports eight roles: super administrator, administrator, organizer, referee, team owner, player, spectator, and sponsor. Permissions are enforced on the API and reflected in navigation.

## Getting started

1. Register at `/register` or sign in at `/login`.
2. Complete your profile in **Dashboard → Settings** (name, country, bio, in-game handles, avatar).
3. Follow games, teams, and players to personalize the homepage and notifications.

Demo accounts (password `Password123!`):

| Role | Email |
| --- | --- |
| Super admin | `admin@arenax.gg` |
| Moderator / admin | `moderator@arenax.gg` |
| Organizer | `organizer@arenax.gg` |
| Referee | `referee@arenax.gg` |
| Sponsor | `sponsor@arenax.gg` |

## Players and spectators

- **Explore** tournaments by status, game, format, and region at `/tournaments`.
- **Watch live** matches at `/live`; open a match for scoreboard, chat, and evidence.
- **Rankings** at `/rankings` support players/teams, global/game/country scopes, and history.
- **Games** and **Teams** directories expose rosters, achievements, and statistics.
- **News** and **Search** provide editorial content and global search.
- Follow entities to receive notifications and see them on your dashboard.
- Manage notification channels in **Dashboard → Notifications → Preferences**.

## Players: teams and registration

- Create a team in **Dashboard → Teams**, choose a game, logo, and roster rules.
- Invite members by email; invited users accept or decline from their dashboard.
- Review join applications, set captain, remove members, and toggle roster lock.
- Register for tournaments from an event page. Team events require captain/owner registration.
- Track approvals and payment status in **Dashboard → Registrations**.
- Withdraw before roster lock; refunds follow the organizer's policy.

## Organizers

### Create an event

Open **Dashboard → Organizer Hub → New tournament** and complete:

1. Game, title, description, format, participant type, region/platform.
2. Capacity, entry fee, currency, prize pool.
3. Registration and event schedule.
4. Settings: best-of, auto-approve, auto-verify results, groups, Swiss rounds, third-place match, waitlist, draw/win points.

Save as draft, then publish as **published**, **registration open**, or **private** from the event manager.

### Manage registrations

In the event manager:

- Filter by status and review pending entrants.
- Approve, reject with a reason, or request correction.
- Set seeds manually and lock registration when the field is final.
- Waitlisted entrants can be promoted by approving them.

### Generate brackets and schedule matches

- Open the **Bracket** tab and generate the bracket (force regeneration replaces existing nodes).
- Swiss events use **Next Swiss round**; group events can generate playoffs.
- Matches are created with scheduled times; edit/reschedule from the match console.
- Use the **Matches** tab to assign referees, publish room credentials, start/cancel matches, and verify results.

### Announcements, sponsors, finance, broadcast

- **Announcements** notify registered participants.
- **Sponsors** reviews sponsorship applications, negotiates, approves/rejects, and attaches approved sponsors.
- **Finance** generates prize payouts from the configured distribution and marks them paid with references.
- **Broadcast** adds Twitch/YouTube/Kick streams and creates public overlays. Copy the overlay URL into OBS; match overlays update in real time.
- Analytics summarize registrations, fill rate, matches, disputes, and revenue.

## Referees

Open **Dashboard → Referee Desk**:

- **My matches** lists assigned matches; open the console to publish room credentials, start, cancel, reschedule, post messages, upload evidence, and submit results.
- **Disputes** shows assigned/raised disputes; discuss, add internal notes, request evidence, change status, resolve with a decision, or escalate to admins.
- Result flows: submit → participants accept or dispute → referee/organizer verifies. Verified results update brackets, standings, and rankings.

## Sponsors

- Without a sponsor profile, submit company and contact details for admin approval.
- Once approved, browse packages and apply to events with a campaign message.
- Track application status in the Sponsor hub; organizers negotiate and approve campaigns.

## Administrators

Admin routes require `admin` or `super_admin`.

| Page | Capabilities |
| --- | --- |
| Admin overview | Platform metrics, charts, moderation queues, recent activity. |
| Tournaments | Search/filter events, change status, feature events, open organizer manager. |
| Users | Search/filter by role/status, suspend/restore, change roles. |
| Teams | Moderate status and roster locks. |
| Games | Create/edit/delete game catalogue, roster rules, platforms, scoring style. |
| Sponsors | Approve/reject/suspend sponsor profiles. |
| Newsroom | Draft and publish articles. |
| Payments | Audit transactions, refunds, and payouts. |
| Reports | Investigate, resolve, dismiss community reports. |
| Platform settings | Edit grouped system settings and public flags. |
| Logs | Audit trail and activity feed with filters. |

Role changes are restricted to super administrators. Suspending your own account is blocked.

## Spectators and broadcasters

- `/scoreboard/match/:id` and `/scoreboard/tournament/:id` are full-screen, shell-free scoreboards suitable for OBS/browser sources.
- `/overlay/:token` is a transparent overlay. Add `?theme=light|neon` or use the layout saved by the organizer.
- Scoreboards poll and subscribe to realtime channels so scores, results, and events update automatically.

## Notifications

- In-app inbox with unread counts in the dashboard sidebar.
- Email/SMS preferences per event type (registration, match, result, dispute, team, tournament, payment).
- Realtime alerts use the private user channel.

## Troubleshooting

- **Cannot register**: event may be full, closed, private, or your roster may violate game rules.
- **Result rejected**: open the match console for the reason, correct evidence, and resubmit.
- **No bracket generated**: approve enough participants and ensure the event status allows bracket generation.
- **Overlay blank**: verify the token, that the overlay is active, and that the match/tournament has data.
- **WebSocket disconnected**: confirm Reverb is running and the frontend Reverb host/port/scheme match the backend.
