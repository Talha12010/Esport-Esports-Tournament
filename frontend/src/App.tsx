import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RequireAuth, RequireRole } from '@/components/layout/guards';

const Home = lazy(() => import('@/pages/public/Home').then((module) => ({ default: module.Home })));
const Tournaments = lazy(() => import('@/pages/public/Tournaments').then((module) => ({ default: module.Tournaments })));
const TournamentDetail = lazy(() => import('@/pages/public/TournamentDetail').then((module) => ({ default: module.TournamentDetail })));
const Games = lazy(() => import('@/pages/public/Games').then((module) => ({ default: module.Games })));
const GameDetail = lazy(() => import('@/pages/public/Games').then((module) => ({ default: module.GameDetail })));
const Teams = lazy(() => import('@/pages/public/Teams').then((module) => ({ default: module.Teams })));
const TeamDetail = lazy(() => import('@/pages/public/Teams').then((module) => ({ default: module.TeamDetail })));
const Players = lazy(() => import('@/pages/public/Players').then((module) => ({ default: module.Players })));
const PlayerDetail = lazy(() => import('@/pages/public/Players').then((module) => ({ default: module.PlayerDetail })));
const Rankings = lazy(() => import('@/pages/public/Rankings').then((module) => ({ default: module.Rankings })));
const News = lazy(() => import('@/pages/public/News').then((module) => ({ default: module.News })));
const NewsDetail = lazy(() => import('@/pages/public/News').then((module) => ({ default: module.NewsDetail })));
const Search = lazy(() => import('@/pages/public/Search').then((module) => ({ default: module.Search })));
const Login = lazy(() => import('@/pages/public/AuthPages').then((module) => ({ default: module.Login })));
const Register = lazy(() => import('@/pages/public/AuthPages').then((module) => ({ default: module.Register })));
const VerifyEmail = lazy(() => import('@/pages/public/VerifyEmail').then((module) => ({ default: module.VerifyEmail })));
const NotFound = lazy(() => import('@/pages/public/NotFound').then((module) => ({ default: module.NotFound })));
const LiveMatches = lazy(() => import('@/pages/public/LiveMatches').then((module) => ({ default: module.LiveMatches })));
const About = lazy(() => import('@/pages/public/About').then((module) => ({ default: module.About })));
const ScoreboardPage = lazy(() => import('@/pages/public/ScoreboardPage').then((module) => ({ default: module.ScoreboardPage })));
const OverlayPage = lazy(() => import('@/pages/public/OverlayPage').then((module) => ({ default: module.OverlayPage })));
const DashboardHome = lazy(() => import('@/pages/dashboard/DashboardHome').then((module) => ({ default: module.DashboardHome })));
const DashboardMatches = lazy(() => import('@/pages/dashboard/DashboardMatches').then((module) => ({ default: module.DashboardMatches })));
const DashboardTeams = lazy(() => import('@/pages/dashboard/DashboardTeams').then((module) => ({ default: module.DashboardTeams })));
const DashboardRegistrations = lazy(() => import('@/pages/dashboard/DashboardRegistrations').then((module) => ({ default: module.DashboardRegistrations })));
const DashboardNotifications = lazy(() => import('@/pages/dashboard/DashboardNotifications').then((module) => ({ default: module.DashboardNotifications })));
const DashboardSettings = lazy(() => import('@/pages/dashboard/DashboardSettings').then((module) => ({ default: module.DashboardSettings })));
const OrganizerTournaments = lazy(() => import('@/pages/dashboard/OrganizerTournaments').then((module) => ({ default: module.OrganizerTournaments })));
const OrganizerNewTournament = lazy(() => import('@/pages/dashboard/OrganizerNewTournament').then((module) => ({ default: module.OrganizerNewTournament })));
const OrganizerTournamentManage = lazy(() => import('@/pages/dashboard/OrganizerTournamentManage').then((module) => ({ default: module.OrganizerTournamentManage })));
const RefereeDashboard = lazy(() => import('@/pages/dashboard/RefereeDashboard').then((module) => ({ default: module.RefereeDashboard })));
const SponsorDashboard = lazy(() => import('@/pages/dashboard/SponsorDashboard').then((module) => ({ default: module.SponsorDashboard })));
const AdminOverview = lazy(() => import('@/pages/dashboard/AdminOverview').then((module) => ({ default: module.AdminOverview })));
const AdminUsers = lazy(() => import('@/pages/dashboard/AdminUsers').then((module) => ({ default: module.AdminUsers })));
const AdminSettings = lazy(() => import('@/pages/dashboard/AdminSettings').then((module) => ({ default: module.AdminSettings })));
const AdminLogs = lazy(() => import('@/pages/dashboard/AdminLogs').then((module) => ({ default: module.AdminLogs })));
const AdminTournaments = lazy(() => import('@/pages/dashboard/AdminTournaments').then((module) => ({ default: module.AdminTournaments })));
const AdminTeams = lazy(() => import('@/pages/dashboard/AdminTeams').then((module) => ({ default: module.AdminTeams })));
const AdminGames = lazy(() => import('@/pages/dashboard/AdminGames').then((module) => ({ default: module.AdminGames })));
const AdminSponsors = lazy(() => import('@/pages/dashboard/AdminSponsors').then((module) => ({ default: module.AdminSponsors })));
const AdminNews = lazy(() => import('@/pages/dashboard/AdminNews').then((module) => ({ default: module.AdminNews })));
const AdminPayments = lazy(() => import('@/pages/dashboard/AdminPayments').then((module) => ({ default: module.AdminPayments })));
const AdminReports = lazy(() => import('@/pages/dashboard/AdminReports').then((module) => ({ default: module.AdminReports })));

const adminOnly = (element: ReactNode) => (
  <RequireRole roles={['admin', 'super_admin']}>{element}</RequireRole>
);

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-volt-500 border-t-transparent" aria-label="Loading" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="tournaments" element={<Tournaments />} />
          <Route path="tournaments/:slug" element={<TournamentDetail />} />
          <Route path="games" element={<Games />} />
          <Route path="games/:slug" element={<GameDetail />} />
          <Route path="teams" element={<Teams />} />
          <Route path="teams/:slug" element={<TeamDetail />} />
          <Route path="players" element={<Players />} />
          <Route path="players/:username" element={<PlayerDetail />} />
          <Route path="rankings" element={<Rankings />} />
          <Route path="news" element={<News />} />
          <Route path="news/:slug" element={<NewsDetail />} />
          <Route path="search" element={<Search />} />
          <Route path="live" element={<LiveMatches />} />
          <Route path="about" element={<About />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path="/scoreboard/:type/:id" element={<ScoreboardPage />} />
        <Route path="/overlay/:token" element={<OverlayPage />} />

        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <DashboardLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardHome />} />
          <Route path="matches" element={<DashboardMatches />} />
          <Route path="teams" element={<DashboardTeams />} />
          <Route path="registrations" element={<DashboardRegistrations />} />
          <Route path="notifications" element={<DashboardNotifications />} />
          <Route path="settings" element={<DashboardSettings />} />
          <Route
            path="organizer"
            element={
              <RequireRole roles={['organizer', 'admin', 'super_admin']}>
                <OrganizerTournaments />
              </RequireRole>
            }
          />
          <Route
            path="organizer/new"
            element={
              <RequireRole roles={['organizer', 'admin', 'super_admin']}>
                <OrganizerNewTournament />
              </RequireRole>
            }
          />
          <Route
            path="organizer/tournaments/:id"
            element={
              <RequireRole roles={['organizer', 'admin', 'super_admin']}>
                <OrganizerTournamentManage />
              </RequireRole>
            }
          />
          <Route
            path="referee"
            element={
              <RequireRole roles={['referee', 'admin', 'super_admin']}>
                <RefereeDashboard />
              </RequireRole>
            }
          />
          <Route
            path="sponsor"
            element={
              <RequireRole roles={['sponsor', 'admin', 'super_admin']}>
                <SponsorDashboard />
              </RequireRole>
            }
          />
          <Route path="admin" element={adminOnly(<AdminOverview />)} />
          <Route path="admin/users" element={adminOnly(<AdminUsers />)} />
          <Route path="admin/tournaments" element={adminOnly(<AdminTournaments />)} />
          <Route path="admin/teams" element={adminOnly(<AdminTeams />)} />
          <Route path="admin/games" element={adminOnly(<AdminGames />)} />
          <Route path="admin/sponsors" element={adminOnly(<AdminSponsors />)} />
          <Route path="admin/news" element={adminOnly(<AdminNews />)} />
          <Route path="admin/payments" element={adminOnly(<AdminPayments />)} />
          <Route path="admin/reports" element={adminOnly(<AdminReports />)} />
          <Route path="admin/settings" element={adminOnly(<AdminSettings />)} />
          <Route path="admin/logs" element={adminOnly(<AdminLogs />)} />
        </Route>
      </Routes>
    </Suspense>
  );
}
